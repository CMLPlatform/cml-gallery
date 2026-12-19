#!/usr/bin/env node
// Fails when a built page goes over its page-weight budget. Reads dist/ only:
//   pnpm run build && pnpm run test:weight      (or: node scripts/page-weight.mjs <dist>)
//
// Bytes are what a cold visit downloads: gzip size (zlib default level) of HTML, CSS, JS
// and SVG, raw size of everything else. Each resource counts once per page. Counted:
// - the page; its stylesheets, inline <style> blocks and what their url() and @import name;
//   its scripts (src, inline modules, modulepreload) and their static imports;
// - <link rel=icon|preload>, <img>, <iframe>, <embed>, <object> and <video poster>;
// - for each <img srcset>, <picture>, <video> and <audio>, the largest candidate in bytes. In a
//   <picture> or a media element with <source> children, every <source> is a candidate and
//   the <img> or src fallback is not: it reaches only browsers without WebP.
// - fonts: in an @font-face src list only the first url() (woff2, which every target browser
//   takes), and no file of a non-latin subset (latin-ext, vietnamese, cyrillic, greek, ...):
//   the pages are English, so unicode-range keeps browsers from fetching those.
// Not counted: dynamic import(), fetch() from scripts, url() in style="" attributes, and what
// an <iframe>'s own page loads. data: URIs are inside the page already. A reference outside
// dist (another origin or path) or a tag without one fails the run.
import { readdir, readFile } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

// Measured weight plus about 15%, in bytes. To raise one deliberately, build, run this
// script, set the limit to the printed value plus about 15%, and say why in the commit body.
// Home HTML also gets `perProject` bytes for each record in projects.json (a row is about
// 250 B gzip), so adding projects does not need a budget change.
// The HTML limits include about 800 B for a content security policy meta tag: its hashes
// do not compress.
export const budgets = {
  home: { total: 207_200, html: 4_700, perProject: 300, css: 7_100, js: 7_500, images: 7_600, fonts: 180_400 },
  project: { total: 197_700, html: 6_400, css: 6_200, js: 900, images: 5_900, fonts: 180_400 },
  'project with preview': { total: 258_200, html: 6_000, css: 6_200, js: 900, images: 64_900, fonts: 180_400 },
  trail: { total: 190_700, html: 6_200, css: 3_700, js: 0, images: 500, fonts: 180_400 },
  404: { total: 188_100, html: 3_700, css: 3_700, js: 0, images: 500, fonts: 180_400 },
};
const kinds = ['html', 'css', 'js', 'images', 'fonts'];
const base = '/cml-gallery/';
const root = `http://site${base}`;

const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)=("[^"]*"|'[^']*'|[^\s>]+)/g)].map(([, k, v]) => [k, v.replace(/^["']|["']$/g, '')]));
const tags = (html, name) => [...html.matchAll(new RegExp(`<(${name})\\b[^>]*>`, 'gi'))].map(([tag, tagName]) => ({ tagName, ...attrs(tag) }));
const bodies = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*)>([\\s\\S]*?)</${name}>`, 'gi'))];
const candidates = ({ srcset, src }) => (srcset ? srcset.split(',').map((c) => c.trim().split(/\s+/)[0]) : [src]);
const kindOf = (file) =>
  /\.html$/.test(file) ? 'html' : /\.css$/.test(file) ? 'css' : /\.m?js$/.test(file) ? 'js' : /\.(woff2?|ttf|otf)$/.test(file) ? 'fonts' : 'images';
const otherSubset = /-(latin-ext|vietnamese|cyrillic|greek|hebrew|arabic|devanagari|math|symbols)\b/;
const firstFontSource = (css) => css.replace(/\bsrc\s*:([^;}]*)/g, (_, list) => `src:${list.split(/,(?=\s*url\()/)[0]}`);
const staticImports = /(?:\bfrom|\bimport)\s*["'`]((?:\.{1,2})?\/[^"'`]+)["'`]/g;

function classify(page, html) {
  if (page === '404.html') return '404';
  if (page === 'index.html') return 'home';
  if (/^trails\/[^/]+\/index\.html$/.test(page)) return 'trail';
  if (/^projects\/[^/]+\/index\.html$/.test(page)) return /<picture\b/i.test(html) ? 'project with preview' : 'project';
  return undefined;
}

async function pageWeight(dist, page, size) {
  const html = await readFile(join(dist, page), 'utf8');
  const pageUrl = new URL(page, root);
  const missing = (file) => () => Promise.reject(new Error(`${page}: references ${base}${file}, which is not in ${dist}`));
  const bytes = (file) => size(file).catch(missing(file));
  const resolve = (ref, what, from = pageUrl) => {
    if (!ref) throw new Error(`${page}: ${what} has no URL`);
    if (/^(data:|#)/.test(ref)) return undefined;
    const { pathname, origin } = new URL(ref, from);
    if (origin !== pageUrl.origin || !pathname.startsWith(base)) throw new Error(`${page}: ${what} ${ref} is outside ${base}, so its bytes cannot be counted`);
    return decodeURIComponent(pathname.slice(base.length));
  };
  const files = { html: new Set([page]), css: new Set(), js: new Set(), images: new Set(), fonts: new Set() };
  const scan = [];
  const add = (file) => {
    const kind = file && kindOf(file);
    if (!file || files[kind].has(file)) return;
    files[kind].add(file);
    if (kind === 'css' || kind === 'js') scan.push(file);
  };
  const addLargest = async (refs, what) => {
    const found = refs.map((ref) => resolve(ref, what)).filter(Boolean);
    const sized = await Promise.all(found.map(async (file) => [await bytes(file), file]));
    add(sized.sort(([a], [b]) => b - a)[0]?.[1]);
  };

  const blocks = [...html.matchAll(/<(picture|video|audio)\b[\s\S]*?<\/\1>/gi)].map(([block]) => block);
  const rest = blocks.reduce((left, block) => left.replace(block, ''), html);
  for (const block of blocks) {
    const sources = tags(block, 'source').flatMap(candidates);
    const own = tags(block, 'img|video|audio')[0] ?? {};
    if (own.poster) add(resolve(own.poster, '<video poster>'));
    await addLargest(sources.length ? sources : candidates(own), `<${own.tagName ?? 'source'}>`);
  }
  for (const img of tags(rest, 'img')) await addLargest(candidates(img), '<img>');
  for (const link of tags(html, 'link')) {
    if (/(^|\s)(stylesheet|preload|modulepreload|[\w-]*icon)(\s|$)/.test(link.rel ?? '')) add(resolve(link.href, `<link rel="${link.rel}">`));
  }
  for (const element of tags(rest, 'script|iframe|embed|object')) {
    if (element.tagName.toLowerCase() === 'script' && !element.src) continue;
    add(resolve(element.src ?? element.data, `<${element.tagName}>`));
  }

  // Inline <style> and module <script> bodies count with the page; follow what they reference.
  const todo = [
    ...bodies(html, 'style').map(([, , code]) => ({ code, from: pageUrl, css: true })),
    ...bodies(html, 'script')
      .filter(([, open]) => /type=["']?module/.test(open))
      .map(([, , code]) => ({ code, from: pageUrl, css: false })),
  ];
  const read = async (file) => ({
    code: await readFile(join(dist, file), 'utf8').catch(missing(file)),
    from: new URL(file, root),
    css: kindOf(file) === 'css',
  });
  while (todo.length || scan.length) {
    const { code, from, css } = todo.pop() ?? (await read(scan.pop()));
    if (css) {
      for (const [, url, imported] of firstFontSource(code).matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)|@import\s*["']([^"']+)["']/g)) {
        const file = resolve(url ?? imported, 'CSS url()', from);
        if (!(file && kindOf(file) === 'fonts' && otherSubset.test(file))) add(file);
      }
    } else {
      for (const [, ref] of code.matchAll(staticImports)) add(resolve(ref, 'import', from));
    }
  }

  const weight = { total: 0 };
  for (const kind of kinds) {
    weight[kind] = 0;
    for (const file of files[kind]) weight[kind] += await bytes(file);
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
    if (!budget) continue;
    row.budget = { ...budget };
    if (budget.perProject) {
      row.budget.html += budget.perProject * projects;
      row.budget.total += budget.perProject * projects;
    }
    row.over = ['total', ...kinds].filter((kind) => row.weight[kind] > row.budget[kind]);
  }
  return rows;
}

export function report(rows) {
  const cells = (row) => ['total', ...kinds].map((k) => `${row.weight[k].toLocaleString('en')}${row.over?.includes(k) ? ` > ${row.budget[k].toLocaleString('en')}` : ''}`);
  const table = [['page', 'type', 'total', ...kinds], ...rows.map((row) => [row.page, row.type ?? '?', ...cells(row)])];
  const widths = table[0].map((_, i) => Math.max(...table.map((r) => r[i].length)));
  const lines = table.map((r) => r.map((c, i) => c.padEnd(widths[i])).join('  ').trimEnd());
  const unknown = rows.filter((row) => !row.type);
  const failed = rows.filter((row) => row.over?.length);
  lines.push('');
  for (const row of unknown) {
    lines.push(`${row.page}: no budget for this page type. Add its type to classify() and its limits to budgets in scripts/page-weight.mjs.`);
  }
  if (failed.length) {
    lines.push(`${failed.length} page(s) over budget (bytes now > budget): ${failed.map((r) => `${r.page} (${r.over.join(', ')})`).join('; ')}`);
  }
  if (!unknown.length && !failed.length) lines.push(`All ${rows.length} pages within budget.`);
  return { text: lines.join('\n'), ok: !unknown.length && !failed.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = process.argv[2] ?? 'dist';
  try {
    const { text, ok } = report(await measure(dist));
    console.log(`Page weight for ${dist} (bytes as served)\n${text}`);
    process.exitCode = ok ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
