#!/usr/bin/env node
// Fails when a built page goes over its page-weight budget. Reads dist/ only:
//   pnpm run build && pnpm run test:weight      (or: node scripts/page-weight.mjs <dist>)
//
// Bytes are what a cold visit downloads: gzip size (zlib default level) of HTML, CSS, JS
// and SVG, raw size of other images and fonts. Each resource counts once per page. Counted:
// the page, its stylesheets, its module scripts and their static imports, every <img> and
// icon <link>, and the latin woff2 files the page's CSS declares. For a <picture>, only the
// largest candidate of its first <source> counts (what a desktop browser that supports it
// fetches at a high pixel ratio); the <img> fallback inside it does not.
import { readdir, readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Measured weight plus about 15%, in bytes. To raise one deliberately, build, run this
// script, set the limit to the printed value plus about 15%, and say why in the commit body.
// Home HTML also gets `perProject` bytes for each record in projects.json (a row is about
// 250 B gzip), so adding projects does not need a budget change.
export const budgets = {
  home: { total: 207_200, html: 4_700, perProject: 300, css: 7_100, js: 7_500, images: 7_600, fonts: 180_400 },
  project: { total: 196_800, html: 5_500, css: 6_200, js: 900, images: 5_900, fonts: 180_400 },
  'project with preview': { total: 257_400, html: 5_200, css: 6_200, js: 900, images: 64_900, fonts: 180_400 },
  trail: { total: 189_800, html: 5_300, css: 3_700, js: 0, images: 500, fonts: 180_400 },
  404: { total: 187_300, html: 2_900, css: 3_700, js: 0, images: 500, fonts: 180_400 },
};
const kinds = ['html', 'css', 'js', 'images', 'fonts'];
const base = '/cml-gallery/';

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)=("[^"]*"|'[^']*'|[^\s>]+)/g)].map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')]));
const tags = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'gi'))].map(([tag]) => attrs(tag));
const largest = (srcset) =>
  srcset.split(',').map((c) => c.trim().split(/\s+/)).sort((a, b) => Number.parseFloat(b[1] ?? '1') - Number.parseFloat(a[1] ?? '1'))[0][0];

function classify(page, html) {
  if (page === '404.html') return '404';
  if (page === 'index.html') return 'home';
  if (/^trails\/[^/]+\/index\.html$/.test(page)) return 'trail';
  if (/^projects\/[^/]+\/index\.html$/.test(page)) return /<picture\b/i.test(html) ? 'project with preview' : 'project';
  return undefined;
}

async function pageWeight(dist, page, size) {
  const html = await readFile(join(dist, page), 'utf8');
  const url = new URL(page, `http://site${base}`);
  const local = (ref) => {
    const { pathname, origin } = new URL(ref, url);
    if (origin !== url.origin || !pathname.startsWith(base)) throw new Error(`${page}: unexpected reference ${ref}`);
    return decodeURIComponent(pathname.slice(base.length));
  };
  const files = { html: new Set([page]), css: new Set(), js: new Set(), images: new Set(), fonts: new Set() };
  for (const link of tags(html, 'link')) {
    if (link.rel === 'stylesheet') files.css.add(local(link.href));
    if (/\bicon\b/.test(link.rel ?? '')) files.images.add(local(link.href));
  }
  const scripts = tags(html, 'script').filter((s) => s.src).map((s) => local(s.src));
  while (scripts.length) {
    const file = scripts.pop();
    if (files.js.has(file)) continue;
    files.js.add(file);
    const code = await readFile(join(dist, file), 'utf8');
    for (const [, ref] of code.matchAll(/(?:\bfrom|\bimport)\s*["'`](\.{1,2}\/[^"'`]+)["'`]/g)) {
      scripts.push(local(new URL(ref, new URL(file, `http://site${base}`)).pathname));
    }
  }
  const pictures = [...html.matchAll(/<picture\b[\s\S]*?<\/picture>/gi)].map(([p]) => p);
  for (const picture of pictures) {
    const [source] = tags(picture, 'source');
    const img = tags(picture, 'img')[0] ?? {};
    files.images.add(local(source?.srcset ? largest(source.srcset) : img.srcset ? largest(img.srcset) : img.src));
  }
  for (const img of tags(pictures.reduce((rest, p) => rest.replace(p, ''), html), 'img')) {
    files.images.add(local(img.srcset ? largest(img.srcset) : img.src));
  }
  for (const css of files.css) {
    const code = await readFile(join(dist, css), 'utf8');
    for (const [, ref] of code.matchAll(/url\(["']?([^"')]+-latin-(?!ext)[^"')]+\.woff2)["']?\)/g)) files.fonts.add(local(ref));
  }
  const weight = { total: 0 };
  for (const kind of kinds) {
    weight[kind] = 0;
    for (const file of files[kind]) weight[kind] += await size(file);
    weight.total += weight[kind];
  }
  return { page, type: classify(page, html), weight };
}

export async function measure(dist) {
  const cache = new Map();
  const size = (file) => {
    if (!cache.has(file)) {
      cache.set(file, readFile(join(dist, file)).then((body) => (/\.(html|css|js|svg)$/.test(file) ? gzipSync(body).length : body.length)));
    }
    return cache.get(file);
  };
  const pages = (await readdir(dist, { recursive: true }))
    .filter((f) => f.endsWith('.html'))
    .map((f) => f.split(sep).join('/'))
    .sort();
  const projects = JSON.parse(await readFile(join(dist, 'projects.json'), 'utf8')).length;
  const rows = await Promise.all(pages.map((page) => pageWeight(dist, page, size)));
  for (const row of rows) {
    const budget = budgets[row.type];
    row.budget = budget && { ...budget };
    if (budget?.perProject) {
      row.budget.html += budget.perProject * projects;
      row.budget.total += budget.perProject * projects;
    }
    row.over = budget ? ['total', ...kinds].filter((kind) => row.weight[kind] > row.budget[kind]) : ['no budget for this page type'];
  }
  return rows;
}

export function report(rows) {
  const cells = (row) => ['total', ...kinds].map((k) => `${row.weight[k].toLocaleString('en')}${row.over.includes(k) ? ` > ${row.budget[k].toLocaleString('en')}` : ''}`);
  const table = [['page', 'type', 'total', ...kinds], ...rows.map((row) => [row.page, row.type ?? '?', ...cells(row)])];
  const widths = table[0].map((_, i) => Math.max(...table.map((r) => r[i].length)));
  const lines = table.map((r) => r.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd());
  const failed = rows.filter((row) => row.over.length);
  lines.push(
    failed.length
      ? `\n${failed.length} page(s) over budget (bytes now > budget): ${failed.map((r) => `${r.page} (${r.over.join(', ')})`).join('; ')}`
      : `\nAll ${rows.length} pages within budget.`,
  );
  return { text: lines.join('\n'), ok: failed.length === 0 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'dist';
  const { text, ok } = report(await measure(dist));
  console.log(`Page weight for ${dist} (bytes as served)\n${text}`);
  process.exitCode = ok ? 0 : 1;
}
