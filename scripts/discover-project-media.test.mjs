import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import manifest from '../src/lib/project-media.json' with { type: 'json' };
import { discover, discoverProject, readHead, stageProjectMedia } from './discover-project-media.mjs';

const site = 'https://projects.example.net/explorer/';

test('discovers a same-origin SVG and Open Graph card from the document head', () => {
  const html = `
    <!-- <meta property="og:image" content="comment.png"> -->
    <script>const text = '<link rel="icon" href="script.svg">';</script>
    <link href="/icon.ico" rel="shortcut icon">
    <LINK href="icon.svg" REL="icon">
    <meta property="og:image" content="https://other.example.net/card.png">
    <meta property="og:image" content="card.png?rev=1&amp;size=wide">
    <meta name="twitter:image" content="fallback.png">
  `;
  assert.deepEqual(discover(html, site), {
    icon: `${site}icon.svg`,
    preview: `${site}card.png?rev=1&size=wide`,
  });
});

test('rejects unusable sources and reads a Twitter fallback', () => {
  const html = `
    <link rel=prefetch href=not-an-icon.svg>
    <link rel=icon href="http://projects.example.net/icon.ico">
    <link rel=icon href="data:image/svg+xml,bad">
    <link rel=icon href="https://other.example.net/icon.svg">
    <meta property="og:image" content="https://name@projects.example.net/card.png">
    <meta name=twitter:image content=//projects.example.net/fallback.png>
  `;
  assert.deepEqual(discover(html, site), {
    icon: undefined,
    preview: 'https://projects.example.net/fallback.png',
  });
});

test('reads only the head of an explicit, HTTPS project site without following redirects', async () => {
  const html = '<head><link rel=icon href=icon.svg></head><body><link rel=icon href=unused.svg></body>';
  const head = await readHead(site, async (url, opts) => {
    assert.equal(url, site);
    assert.equal(opts.redirect, 'error');
    return new Response(html, { headers: { 'content-type': 'text/html' } });
  });
  assert.equal(head, '<head><link rel=icon href=icon.svg>');
  await assert.rejects(() => readHead(site, async () => new Response('not html')), /Expected an HTML/);
  const noRequest = () => assert.fail('Made a request to an invalid project site');
  await assert.rejects(() => readHead('http://projects.example.net', noRequest), /public HTTPS/);
  await assert.rejects(() => readHead('https://name@projects.example.net', noRequest), /public HTTPS/);
  await assert.rejects(
    () => readHead(site, async () => new Response('x'.repeat(100_000), { headers: { 'content-type': 'text/html' } })),
    /head exceeds/,
  );
});

test('uses publicly posted GitHub metadata as a separate fallback, not as the site logo', async () => {
  const repo = 'https://github.com/test-org/example';
  const thumbnail = 'https://opengraph.githubassets.com/hash/test-org/example';
  const avatar = 'https://avatars.githubusercontent.com/u/12345?v=4';
  const requests = [];
  const found = await discoverProject({ site, repo }, async (url, opts) => {
    requests.push(url);
    assert.equal(opts.redirect, 'error');
    if (url === site) return new Response('<link rel=icon href="real.svg"></head>', { headers: { 'content-type': 'text/html' } });
    if (url === repo) {
      return new Response(`<meta property=og:image content="https://opengraph.githubassets.com.example.net/bad.png">
        <meta property=og:image content="${thumbnail}"></head>`, { headers: { 'content-type': 'text/html' } });
    }
    assert.equal(url, 'https://api.github.com/users/test-org');
    return Response.json({ avatar_url: avatar });
  });
  assert.equal(requests.length, 3);
  assert.deepEqual(found, { icon: site + 'real.svg', preview: undefined, githubPreview: thumbnail, githubOwnerAvatar: avatar, warnings: [] });
  await assert.rejects(
    () => discoverProject({ repo: 'https://github.com/test-org/example/issues' }, () => assert.fail('Made a request')),
    /GitHub repository URL/,
  );
});

test('one unavailable source does not hide usable candidates from the other source', async () => {
  const found = await discoverProject({ site, repo: 'https://github.com/test-org/example' }, async (url) => {
    if (url === site) return new Response('<meta property=og:image content="project.png"></head>', { headers: { 'content-type': 'text/html' } });
    return new Response(null, { status: 429 });
  });
  assert.equal(found.preview, site + 'project.png');
  assert.deepEqual(found.warnings, ['GitHub preview: HTTP 429', 'GitHub owner avatar: HTTP 429']);
});

test('stages recognised assets, preserves existing files and skips over-limit or non-image responses', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery-media-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const activityIcon = await readFile(new URL('../public/project-media/activity-browser/icon.png', import.meta.url));
  const candidates = {
    icon: site + 'icon.svg',
    preview: site + 'real.png',
    githubOwnerAvatar: 'https://avatars.githubusercontent.com/u/12345',
    githubPreview: 'https://opengraph.githubassets.com/hash/example',
  };
  const request = async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    if (url === candidates.icon) return new Response('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    if (url === candidates.preview) return new Response(activityIcon);
    if (url === candidates.githubOwnerAvatar) return new Response(new Uint8Array(600_001));
    return new Response('<html>upstream error</html>');
  };
  const result = await stageProjectMedia(directory, candidates, request);
  assert.equal(result.files.icon.path, join(directory, 'icon.svg.txt'));
  assert.equal(result.files.preview.width, 64);
  assert.equal(result.files.preview.height, 64);
  assert.deepEqual(await readFile(result.files.preview.path), activityIcon);
  assert.deepEqual(result.warnings, [
    'githubOwnerAvatar: Response exceeds 600000 bytes', 'githubPreview: Response does not contain a supported image',
  ]);
  const repeat = await stageProjectMedia(directory, { preview: candidates.preview }, request);
  assert.equal(repeat.files.preview, undefined);
  assert.match(repeat.warnings[0], /EEXIST/);
});

test('approved previews exist locally, match declared dimensions and fit the media budget', async () => {
  for (const { site, icon, preview } of Object.values(manifest)) {
    if (icon) {
      const file = await readFile(new URL(`../public/${icon.path}`, import.meta.url));
      if (icon.path.endsWith('.png')) {
        assert.equal(file.subarray(12, 16).toString(), 'IHDR');
        assert.equal(file.readUInt32BE(16), icon.width);
        assert.equal(file.readUInt32BE(20), icon.height);
        assert.ok(file.byteLength < 8 * 1024, `${icon.path} is larger than 8 KiB`);
      } else {
        assert.match(file.toString('utf8'), /^<svg\b/);
        assert.ok(file.byteLength < 4 * 1024, `${icon.path} is larger than 4 KiB`);
      }
    }
    if (preview) {
      assert.equal(new URL(preview.source).origin, new URL(site).origin);
      assert.ok(preview.alt.trim());
      const file = await readFile(new URL(`../public/${preview.path}`, import.meta.url));
      assert.equal(file.subarray(12, 16).toString(), 'IHDR');
      assert.equal(file.readUInt32BE(16), preview.width);
      assert.equal(file.readUInt32BE(20), preview.height);
      assert.ok(file.byteLength < 200 * 1024, `${preview.path} is larger than 200 KiB`);
    }
  }
});
