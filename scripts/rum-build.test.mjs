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

const hashSource = /^'sha256-[A-Za-z0-9+/]+=*'$/;
const fixedDirectives = {
  'default-src': ["'none'"],
  'img-src': ["'self'"],
  'font-src': ["'self'"],
  'form-action': ["'none'"],
  'base-uri': ["'none'"],
  'require-trusted-types-for': ["'script'"],
  'trusted-types': ["'none'"],
  'upgrade-insecure-requests': [],
  'style-src-attr': ["'unsafe-inline'"],
};

function attributes(tag) {
  return Object.fromEntries(
    [...tag.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)]
      .slice(1)
      .map(([, name, ...values]) => [name.toLowerCase(), values.find((value) => value !== undefined) ?? '']),
  );
}

function policies(html) {
  return [...html.matchAll(/<meta\b[^>]*>/gi)]
    .filter(([tag]) => attributes(tag)['http-equiv']?.toLowerCase() === 'content-security-policy')
    .map(({ 0: tag, index }) => ({ index, content: attributes(tag).content ?? '' }));
}

function parsePolicy(page, content) {
  const policy = new Map();
  for (const directive of content.split(';')) {
    const [name, ...sources] = directive.trim().split(/\s+/).filter(Boolean);
    if (!name) continue;
    assert.ok(!policy.has(name.toLowerCase()), `${page}: duplicate ${name}`);
    policy.set(name.toLowerCase(), sources);
  }
  return policy;
}

function inlineBodies(html, element) {
  return [...html.matchAll(new RegExp(`<${element}\\b([^>]*)>([\\s\\S]*?)</${element}\\s*>`, 'gi'))].map(([, attrs, body]) => ({
    attrs: attributes(`<${element}${attrs}>`),
    body,
  }));
}

// Classic and module scripts run; JSON and other data blocks do not, so they need no hash.
const runs = ({ type = '' }) => /^(|module|(text|application)\/(x-)?(javascript|ecmascript))$/i.test(type.trim());

function assertHead(page, html, endpointOrigin) {
  const found = policies(html);
  assert.equal(found.length, 1, `${page}: exactly one CSP meta`);
  const headEnd = html.search(/<\/head\s*>/i);
  assert.ok(headEnd > found[0].index, `${page}: CSP meta sits in the head`);
  const policy = parsePolicy(page, found[0].content);

  const expected = { ...fixedDirectives, ...(endpointOrigin && { 'connect-src': [endpointOrigin] }) };
  // An entry that embeds a frame adds the frame's origin, and only that.
  const frames = policy.get('frame-src');
  for (const source of frames ?? []) assert.match(source, /^https:\/\/[^/'*]+$/, `${page}: frame-src holds only https origins`);
  const names = [...Object.keys(expected), 'script-src', 'style-src', ...(frames ? ['frame-src'] : [])];
  assert.deepEqual([...policy.keys()].sort(), names.sort(), `${page}: directive names`);
  for (const [name, sources] of Object.entries(expected)) assert.deepEqual(policy.get(name), sources, `${page}: ${name}`);
  for (const name of ['script-src', 'style-src']) {
    const [self, ...hashes] = policy.get(name);
    assert.equal(self, "'self'", `${page}: ${name} starts with 'self'`);
    for (const source of hashes) assert.match(source, hashSource, `${page}: ${name} holds only 'self' and hashes`);
  }

  for (const [element, directive] of [['script', 'script-src'], ['style', 'style-src']]) {
    for (const { attrs, body } of inlineBodies(html, element)) {
      if (element === 'script' && ('src' in attrs || !runs(attrs))) continue;
      assert.ok(policy.get(directive).includes(`'${cspHash(body)}'`), `${page}: inline <${element}> hash missing from ${directive}: ${body.slice(0, 60)}`);
    }
  }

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
        const policy = assertHead(page, readFileSync(join(output, page), 'utf8'), endpoint && new URL(endpoint).origin);
        if (endpoint) {
          assert.ok(policy.get('script-src').includes(`'${rumHash}'`), `${page}: RUM script hash`);
        } else {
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

test('sources inlined raw into a <script> cannot close it early', () => {
  const sources = readdirSync(join(root, 'src'), { recursive: true }).filter((file) => file.endsWith('.astro'));
  const raw = sources.flatMap((file) =>
    [...readFileSync(join(root, 'src', file), 'utf8').matchAll(/from\s+['"]([^'"]+)\?raw['"]/g)].map(([, path]) => join(root, 'src', file, '..', path)),
  );
  assert.ok(raw.length >= 3, raw.join(', '));
  for (const path of raw) assert.doesNotMatch(readFileSync(path, 'utf8'), /<\/script/i, path);
});
