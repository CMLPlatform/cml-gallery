import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import manifest from '../src/lib/project-media.json' with { type: 'json' };
import { discover, discoverProject, readHead, stageProjectMedia } from './discover-project-media.mjs';

const run = promisify(execFile);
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

test('decodes numeric URLs and keeps looking past malformed or missing metadata', () => {
  const html = `
    <link rel=icon>
    <link rel=icon href="https://[bad">
    <meta property=og:image>
    <meta property=og:image content="c&#97;rd&#x2e;png?value=&#x110000;">
  `;
  assert.deepEqual(discover(html, site), {
    icon: undefined,
    preview: new URL('card.png?value=&#x110000;', site).href,
  });
});

test('accepts a complete response without a closing head and reports an empty body', async () => {
  const html = '<link rel=icon href=icon.svg>';
  const type = { 'content-type': 'text/html; charset=utf-8' };
  assert.equal(await readHead(site, async () => new Response(html, { headers: type })), html);
  await assert.rejects(() => readHead(site, async () => new Response(null, { headers: type })), /Empty response/);
});

test('rejects malformed or absent sources without leaving the request boundary', async () => {
  await assert.rejects(
    () => discoverProject({}, () => assert.fail('Made a request')),
    /Supply an approved site/,
  );
  const repo = 'https://github.com/example/tool';
  const result = await discoverProject({ repo }, async (url) =>
    url === repo
      ? new Response('<meta property=og:image content="https://[bad">', { headers: { 'content-type': 'text/html' } })
      : Response.json({ avatar_url: 'https://avatars.githubusercontent.com:8443/u/123' }));
  assert.deepEqual(result, { githubPreview: undefined, githubOwnerAvatar: undefined, warnings: [] });
});

test('stages supported formats and refuses HTTP failures, empty bodies and oversized lengths', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery-media-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  assert.deepEqual(await stageProjectMedia(directory, {}, () => assert.fail('Made a request')), {
    files: {}, warnings: [],
  });
  const fixtures = new Map([
    ['icon', Buffer.from('00000100', 'hex')],
    ['preview', Buffer.from('ffd8ff', 'hex')],
    ['githubPreview', Buffer.from('RIFF0000WEBP')],
  ]);
  const candidates = Object.fromEntries([...fixtures.keys()].map((key) => [key, site + key]));
  const result = await stageProjectMedia(directory, candidates, async (url) =>
    new Response(fixtures.get(url.slice(site.length))));
  assert.deepEqual(result.warnings, []);
  for (const [key, extension] of [['icon', 'ico'], ['preview', 'jpg'], ['githubPreview', 'webp']]) {
    assert.equal(result.files[key].path, join(directory, `${key}.${extension}`));
    assert.deepEqual(await readFile(result.files[key].path), fixtures.get(key));
  }
  const rejected = await stageProjectMedia(directory, {
    ...candidates, githubOwnerAvatar: site + 'avatar',
  }, async (url) => {
    switch (url.slice(site.length)) {
      case 'icon': return new Response(null, { status: 404 });
      case 'preview': return new Response(null);
      case 'githubPreview': return new Response('declared too large', { headers: { 'content-length': '600001' } });
      default: return new Response('<svg></svg>');
    }
  });
  assert.deepEqual(Object.keys(rejected.files), ['githubOwnerAvatar']);
  assert.deepEqual(rejected.warnings, [
    'icon: HTTP 404', 'preview: Empty response', 'githubPreview: Response exceeds 600000 bytes',
  ]);
});

test('the media command stages an explicit project and fails clearly on invalid input', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery-media-cli-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('./discover-project-media.mjs', import.meta.url));
  const approvedPages = Object.values(manifest).flatMap(({ site, repo }) => [site, repo].filter(Boolean));
  const setup = `
    const approvedPages = ${JSON.stringify(approvedPages)};
    globalThis.fetch = async (url) => {
      if (url === ${JSON.stringify(site)}) {
        return new Response('<link rel=icon href=icon.svg></head>', { headers: { 'content-type': 'text/html' } });
      }
      if (url === ${JSON.stringify(site + 'icon.svg')}) return new Response('<svg></svg>');
      if (approvedPages.includes(url)) {
        return new Response('<link rel=icon href="/icon.ico"></head>', { headers: { 'content-type': 'text/html' } });
      }
      if (url.startsWith('https://api.github.com/users/')) return Response.json({});
      throw new Error('Unexpected request: ' + url);
    };
  `;
  const args = ['--import', 'data:text/javascript,' + encodeURIComponent(setup), cli];
  const { stdout } = await run(process.execPath, [...args, 'example', '--site', site, '--stage', directory]);
  const result = JSON.parse(stdout);
  assert.equal(result.slug, 'example');
  assert.equal(result.icon, site + 'icon.svg');
  assert.deepEqual(result.warnings, []);
  assert.equal(await readFile(result.files.icon.path, 'utf8'), '<svg></svg>');

  const discovery = await run(process.execPath, args);
  const projects = discovery.stdout.trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(projects.map(({ slug }) => slug), Object.keys(manifest));
  for (const project of projects) {
    assert.equal(project.site, manifest[project.slug].site);
    assert.deepEqual(project.warnings, []);
    assert.equal(project.files, undefined);
  }

  await assert.rejects(
    () => run(process.execPath, [...args, '--site', site]),
    { code: 1, stderr: /Use exactly one project slug/ },
  );
  await assert.rejects(
    () => run(process.execPath, [...args, 'invalid/slug']),
    { code: 1, stderr: /Invalid project slug/ },
  );
  await assert.rejects(
    () => run(process.execPath, [...args, 'no-such-project']),
    { code: 1, stderr: /no-such-project: Supply an approved site or a GitHub repository/ },
  );
  await assert.rejects(
    () => run(process.execPath, [...args, 'example', '--site', site, '--stage', directory]),
    ({ code, stdout }) => code === 1 && /EEXIST/.test(JSON.parse(stdout).warnings[0]),
  );
});

test('crafted heads and SVG prologs are parsed in linear time', async (t) => {
  const head = 96 * 1024;
  const fill = (unit) => unit.repeat(Math.floor(head / unit.length));
  for (const html of [fill('<script'), fill('<meta'), fill('<link '), `<meta "${fill('<meta ')}`, `<meta ${'a'.repeat(96_000)}>`]) {
    const start = performance.now();
    discover(html, site);
    assert.ok(performance.now() - start < 2000, html.slice(0, 12));
  }
  const directory = await mkdtemp(join(tmpdir(), 'gallery-media-svg-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const start = performance.now();
  const result = await stageProjectMedia(directory, { icon: site + 'icon.svg' }, async () =>
    new Response('<!---->'.repeat(4096 / 7) + 'x', { headers: { 'content-type': 'image/svg+xml' } }));
  assert.ok(performance.now() - start < 2000);
  assert.deepEqual(result.warnings, ['icon: Response does not contain a supported image']);
});
