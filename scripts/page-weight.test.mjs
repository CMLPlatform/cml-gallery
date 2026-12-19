import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { measure, report } from './page-weight.mjs';

async function fixture(previewBytes, extra = {}) {
  const dist = await mkdtemp(join(tmpdir(), 'page-weight-'));
  const files = {
    'projects.json': '[{}]',
    '_astro/site.css': '@font-face{src:url(/cml-gallery/_astro/serif-latin-ext.woff2)}@font-face{src:url(/cml-gallery/_astro/serif-latin-400.woff2)}',
    '_astro/serif-latin-400.woff2': randomBytes(100),
    '_astro/serif-latin-ext.woff2': randomBytes(90_000),
    '_astro/page.js': 'import{a}from"./shared.js";a()',
    '_astro/shared.js': 'export const a=()=>1',
    'project-media/demo/preview.png': randomBytes(150_000),
    'project-media/demo/preview-800w.webp': randomBytes(1_000),
    'project-media/demo/preview.webp': randomBytes(previewBytes),
    'index.html': '<link rel="stylesheet" href="/cml-gallery/_astro/site.css"><script type="module" src="/cml-gallery/_astro/page.js"></script>',
    '404.html': '<link rel="stylesheet" href="/cml-gallery/_astro/site.css">',
    'projects/demo/index.html': `<link rel="stylesheet" href="/cml-gallery/_astro/site.css">
      <picture><source type="image/webp" srcset="/cml-gallery/project-media/demo/preview-800w.webp 800w, /cml-gallery/project-media/demo/preview.webp 1200w">
      <img src="/cml-gallery/project-media/demo/preview.png" alt=""></picture>`,
    ...extra,
  };
  for (const [name, body] of Object.entries(files)) {
    await mkdir(join(dist, name, '..'), { recursive: true });
    await writeFile(join(dist, name), body);
  }
  return dist;
}

test('counts what a cold desktop visit fetches and passes pages within budget', async (t) => {
  const dist = await fixture(30_000);
  t.after(() => rm(dist, { recursive: true }));
  const rows = await measure(dist);
  const project = rows.find((row) => row.page === 'projects/demo/index.html');
  assert.equal(project.type, 'project with preview');
  assert.equal(project.weight.images, 30_000, 'Largest WebP candidate only, not the PNG fallback');
  assert.equal(project.weight.fonts, 100, 'Latin font only, not latin-ext');
  assert.ok(rows.find((row) => row.page === 'index.html').weight.js > 0, 'Static imports count');
  assert.deepEqual(rows.map((row) => row.type), ['404', 'home', 'project with preview']);
  assert.ok(report(rows).ok, report(rows).text);
});

test('fails with a readable table when a page goes over budget', async (t) => {
  const dist = await fixture(300_000);
  t.after(() => rm(dist, { recursive: true }));
  const { ok, text } = report(await measure(dist));
  assert.equal(ok, false);
  assert.match(text, /projects\/demo\/index\.html\s+project with preview\s+300,\d{3} >/);
  assert.match(text, /1 page\(s\) over budget.*projects\/demo\/index\.html \(total, images\)/);
});

test('follows CSS url() and @import, inline styles, preloads and media sources', async (t) => {
  const dist = await fixture(30_000, {
    '_astro/extra.css': '.hero{background:url(hero.png)}@font-face{src:url(serif-greek-400.woff2)}',
    '_astro/hero.png': randomBytes(1_000),
    '_astro/serif-greek-400.woff2': randomBytes(50_000),
    '_astro/lead.avif': randomBytes(2_000),
    'media/clip.mp4': randomBytes(3_000),
    'media/clip.webm': randomBytes(4_000),
    'media/poster.jpg': randomBytes(500),
    'trails/demo/index.html': `<style>@import "/cml-gallery/_astro/extra.css";</style>
      <link rel="preload" as="image" href="/cml-gallery/_astro/lead.avif">
      <video poster="/cml-gallery/media/poster.jpg"><source src="/cml-gallery/media/clip.mp4"><source src="/cml-gallery/media/clip.webm"></video>
      <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="">`,
  });
  t.after(() => rm(dist, { recursive: true }));
  const trail = (await measure(dist)).find((row) => row.page === 'trails/demo/index.html');
  assert.equal(trail.weight.images, 1_000 + 2_000 + 4_000 + 500, 'CSS url(), preload, largest <source> and poster; data: skipped');
  assert.ok(trail.weight.css > 0, '@import inside an inline <style> counts');
  assert.equal(trail.weight.fonts, 0, 'Non-latin subsets do not count');
});

test('fails when an asset named by CSS url() goes over budget', async (t) => {
  const dist = await fixture(30_000, {
    '_astro/site.css': '@font-face{src:url(/cml-gallery/_astro/serif-latin-400.woff2)}body{background:url(paper.jpg)}',
    '_astro/paper.jpg': randomBytes(400_000),
  });
  t.after(() => rm(dist, { recursive: true }));
  const { ok, text } = report(await measure(dist));
  assert.equal(ok, false);
  assert.match(text, /404\.html \(total, images\)/);
});

test('fails on a page with no budget and says where to add one', async (t) => {
  const dist = await fixture(30_000, { 'about/index.html': '<p>About</p>' });
  t.after(() => rm(dist, { recursive: true }));
  const { ok, text } = report(await measure(dist));
  assert.equal(ok, false);
  assert.match(text, /^about\/index\.html: no budget for this page type\. Add .*classify\(\).*budgets/m);
  assert.doesNotMatch(text, /over budget/);
});

for (const [name, page, message] of [
  ['an external reference', '<img src="https://images.example.org/x.png" alt="">', /trails\/demo\/index\.html: <img> https:\/\/images\.example\.org\/x\.png is outside/],
  ['an <img> without src', '<img alt="">', /trails\/demo\/index\.html: <img> has no URL/],
  ['a file missing from dist', '<img src="/cml-gallery/gone.png" alt="">', /trails\/demo\/index\.html: references \/cml-gallery\/gone\.png, which is not in/],
]) {
  test(`names the page and reference for ${name}`, async (t) => {
    const dist = await fixture(30_000, { 'trails/demo/index.html': page });
    t.after(() => rm(dist, { recursive: true }));
    await assert.rejects(measure(dist), message);
  });
}
