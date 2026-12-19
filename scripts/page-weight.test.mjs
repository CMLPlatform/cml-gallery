import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { measure, report } from './page-weight.mjs';

async function fixture(previewBytes) {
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
