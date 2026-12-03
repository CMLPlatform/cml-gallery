import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import manifest from '../src/lib/project-media.json' with { type: 'json' };
import { discover, readHead } from './discover-project-media.mjs';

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
