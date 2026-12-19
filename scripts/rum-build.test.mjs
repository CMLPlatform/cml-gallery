import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { cspHash } from '../src/lib/csp.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const cli = join(root, 'node_modules/astro/bin/astro.mjs');
const rumHash = cspHash(readFileSync(join(root, 'src/scripts/rum.js'), 'utf8'));

function policies(html) {
  return [...html.matchAll(/<meta http-equiv="content-security-policy" content="([^"]*)"/g)].map(
    ([, content]) =>
      new Map(
        content
          .split(';')
          .map((directive) => directive.trim().split(/\s+/))
          .filter(([name]) => name)
          .map(([name, ...sources]) => [name, sources]),
      ),
  );
}

function assertHead(page, html) {
  const found = policies(html);
  assert.equal(found.length, 1, `${page}: exactly one CSP meta`);
  const [policy] = found;
  assert.deepEqual(policy.get('default-src'), ["'none'"], page);
  assert.ok(policy.get('script-src')?.length, `${page}: script-src`);
  assert.ok(!policy.get('script-src').includes("'unsafe-inline'"), `${page}: inline scripts need a hash`);
  assert.ok(!policy.get('style-src').includes("'unsafe-inline'"), `${page}: inline styles need a hash`);

  const canonical = [...html.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map(([, url]) => url);
  const ogUrl = [...html.matchAll(/<meta property="og:url" content="([^"]*)"/g)].map(([, url]) => url);
  if (page === '404.html') {
    assert.deepEqual([canonical, ogUrl], [[], []], 'the 404 page has no address of its own');
  } else {
    const path = page.replace(/index\.html$/, '');
    assert.deepEqual(canonical, [`https://cmlplatform.github.io/cml-gallery/${path}`], page);
    assert.deepEqual(ogUrl, canonical, `${page}: og:url matches the canonical link`);
  }
  return policy;
}

test('built pages carry one CSP and canonical link, add RUM only when enabled, and reject unsafe endpoints', () => {
  // Astro renames prerendered assets into the output directory, which must share its filesystem.
  const cache = join(root, '.astro');
  mkdirSync(cache, { recursive: true });
  const output = mkdtempSync(join(cache, 'rum-build-'));
  try {
    for (const endpoint of ['', 'https://rum.example.org/otel', 'http://rum.example.org', 'https://token@rum.example.org', 'https://rum.example.org?token=secret', 'https://rum.example.org#secret']) {
      const result = spawnSync(process.execPath, [cli, 'build', '--outDir', output], {
        cwd: root,
        env: { ...process.env, PUBLIC_RUM_ENDPOINT: endpoint, ASTRO_TELEMETRY_DISABLED: '1' },
        encoding: 'utf8',
      });
      if (endpoint && endpoint !== 'https://rum.example.org/otel') {
        assert.notEqual(result.status, 0, 'unsafe endpoint must fail the build');
        assert.match(result.stdout + result.stderr, /PUBLIC_RUM_ENDPOINT must be an HTTPS proxy URL/);
        continue;
      }
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const pages = readdirSync(output, { recursive: true }).filter((page) => page.endsWith('.html'));
      assert.ok(pages.includes('index.html') && pages.includes('404.html'), pages.join(', '));
      for (const page of pages) {
        const policy = assertHead(page, readFileSync(join(output, page), 'utf8'));
        if (endpoint) {
          assert.deepEqual(policy.get('connect-src'), ['https://rum.example.org'], page);
          assert.ok(policy.get('script-src').includes(`'${rumHash}'`), `${page}: RUM script hash`);
        } else {
          assert.equal(policy.get('connect-src'), undefined, page);
          assert.ok(!policy.get('script-src').includes(`'${rumHash}'`), page);
        }
      }
      const html = readFileSync(join(output, 'index.html'), 'utf8');
      if (endpoint) {
        assert.match(html, /data-endpoint="https:\/\/rum\.example\.org\/otel"/);
        assert.match(html, /WebVital: LCP/);
        assert.doesNotMatch(html, /__OTEL_TOKEN__|Authorization/);
      } else {
        assert.doesNotMatch(html, /data-endpoint=|WebVital: LCP/);
      }
    }
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
});
