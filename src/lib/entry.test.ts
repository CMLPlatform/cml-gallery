import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test as it } from 'node:test';
import { parse } from 'yaml';
import {
  byFeaturedThenName,
  ENTRY_FILES,
  entrySchema,
  publicPath,
  publishEntries,
  SUMMARY_MAX,
} from './entry.ts';

const FRONT_MATTER_FENCE = /^---$/m;

const entry = (links: Record<string, string>) => ({
  name: 'x',
  summary: 'x',
  authors: ['A. Author'],
  department: 'Industrial Ecology',
  type: 'software',
  links,
});

it('links accept web URLs only', () => {
  assert.ok(entrySchema.safeParse(entry({ repo: 'https://github.com/CMLPlatform/r9lab' })).success);
  assert.ok(entrySchema.safeParse(entry({ docs: 'http://example.org' })).success);
  for (const url of ['javascript:alert(1)', 'data:text/html,x', 'ftp://x.org', 'HTTPS://x.org', ' https://x.org']) {
    assert.equal(entrySchema.safeParse(entry({ demo: url })).success, false, url);
  }
});

it('license is an SPDX id and doi a bare DOI', () => {
  const ok = { ...entry({}), license: 'CC-BY-4.0', doi: '10.5281/zenodo.1234567' };
  assert.ok(entrySchema.safeParse(ok).success);
  assert.equal(entrySchema.safeParse({ ...ok, license: 'MIT License' }).success, false);
  assert.equal(entrySchema.safeParse({ ...ok, doi: 'https://doi.org/10.5281/zenodo.1' }).success, false);
});

it('tags are lower-case words joined by dashes', () => {
  assert.ok(entrySchema.safeParse({ ...entry({}), tags: ['open-data', 'lca2'] }).success);
  for (const tag of ['Open Data', 'a|b', 'a,b', '']) {
    assert.equal(entrySchema.safeParse({ ...entry({}), tags: [tag] }).success, false, tag);
  }
});

it('optional search aliases accept short exact phrases, not blank text', () => {
  const raw = entry({});
  assert.equal(entrySchema.parse(raw).searchAliases, undefined);
  assert.deepEqual(entrySchema.parse({ ...raw, searchAliases: [' DPP ', 'product repair'] }).searchAliases, [
    'DPP',
    'product repair',
  ]);
  assert.equal(entrySchema.safeParse({ ...raw, searchAliases: ['  '] }).success, false);
});

it('related entries use slugs and public resources have a label and a web URL', () => {
  const raw = {
    ...entry({}),
    related: ['r9cam'],
    resources: [{ label: ' R9lab vocabulary ', url: 'https://example.org/vocabulary' }],
  };
  assert.deepEqual(entrySchema.parse(raw).resources, [
    { label: 'R9lab vocabulary', url: 'https://example.org/vocabulary' },
  ]);
  for (const bad of [
    { related: ['../r9cam'] },
    { related: ['r9cam.md'] },
    { resources: [{ label: ' ', url: 'https://example.org/vocabulary' }] },
    { resources: [{ label: 'Vocabulary', url: 'javascript:alert(1)' }] },
  ]) {
    assert.equal(entrySchema.safeParse({ ...raw, ...bad }).success, false);
  }
});

it('published entries keep only distinct links to other published entries, in source order', () => {
  const data = entrySchema.parse(entry({}));
  const published = publishEntries([
    { id: 'a', data: { ...data, related: ['b', 'c', 'a', 'd', 'b', 'missing'] } },
    { id: 'b', data: { ...data, status: 'proposal' } },
    { id: 'c', data: { ...data, draft: true } },
    { id: 'd', data: { ...data, related: ['c'] } },
  ]);
  assert.deepEqual(
    published.map((project) => [project.id, project.data.related]),
    [
      ['a', ['b', 'd']],
      ['b', undefined],
      ['d', undefined],
    ],
  );
});

const PUBLIC_PATHS = ['/images/x.png', '/images/my-project/results.svg'];
const OFF_SITE_PATHS = [
  'https://example.org/x.png',
  'images/x.png',
  '//host/x.png',
  '/\\evil.example/x.png',
  '/../x.png',
  '/images/../../x.png',
  'javascript:alert(1)',
];

it('a link image is a root-relative path under /public', () => {
  for (const image of PUBLIC_PATHS) assert.ok(entrySchema.safeParse(entry({ image })).success, image);
  for (const image of OFF_SITE_PATHS) {
    assert.equal(entrySchema.safeParse(entry({ image })).success, false, image);
  }
});

it('a figure src is a root-relative path under /public, or the build stops', () => {
  for (const src of PUBLIC_PATHS) assert.equal(publicPath(src), src);
  for (const src of OFF_SITE_PATHS) {
    assert.throws(() => publicPath(src), { message: new RegExp(`Got: ${RegExp.escape(src)}$`) }, src);
  }
});

it('an unedited copy of either template does not publish', () => {
  for (const name of ['_TEMPLATE.md', '_TEMPLATE-with-media.mdx']) {
    const text = readFileSync(new URL(`../content/projects/${name}`, import.meta.url), 'utf8');
    const front = parse(text.split(FRONT_MATTER_FENCE)[1]);
    const result = entrySchema.safeParse(front);
    assert.equal(result.success, false, name);
    const fields = new Set(result.error?.issues.map(({ path }) => path[0]));
    assert.deepEqual(fields, new Set(['name', 'summary', 'authors']), name);
  }
});

it('the collection loads top-level entry files only, so every id is a slug', (t) => {
  // node:path matchesGlob lets `[^_]` skip a leading dot; the glob loader's tinyglobby does not.
  const { globSync } = createRequire(import.meta.resolve('astro'))('tinyglobby');
  const dir = mkdtempSync(join(tmpdir(), 'entries-'));
  t.after(() => rmSync(dir, { recursive: true }));
  mkdirSync(join(dir, '_drafts'));
  mkdirSync(join(dir, 'archive'));
  const files = ['r9lab.md', 'ramascene.mdx', '_TEMPLATE.md', '_drafts/x.md', 'archive/x.md', 'notes.txt'];
  for (const file of [...files, '.hidden.md', '._x.md']) writeFileSync(join(dir, file), '');
  assert.deepEqual(globSync(ENTRY_FILES, { cwd: dir, expandDirectories: false }).sort(), ['r9lab.md', 'ramascene.mdx']);
});

it('the projects collection loads files through ENTRY_FILES', () => {
  const config = readFileSync(new URL('../content.config.ts', import.meta.url), 'utf8');
  assert.match(config, /glob\(\{ pattern: ENTRY_FILES, base: '\.\/src\/content\/projects' \}\)/);
});

it('a summary may be 160 characters long, not 161', () => {
  assert.ok(entrySchema.safeParse({ ...entry({}), summary: 'x'.repeat(SUMMARY_MAX) }).success);
  const long = { ...entry({}), summary: 'x'.repeat(SUMMARY_MAX + 1) };
  assert.equal(entrySchema.safeParse(long).success, false);
});

it('a published entry keeps no TODO placeholder, padded or in lower case', () => {
  for (const name of ['TODO project name', '  TODO project name', 'todo project name']) {
    assert.equal(entrySchema.safeParse({ ...entry({}), name }).success, false, name);
    assert.ok(entrySchema.safeParse({ ...entry({}), name, draft: true }).success, name);
  }
  assert.equal(
    entrySchema.safeParse({ ...entry({}), name: 'TODO' }).error?.issues[0]?.message,
    'Replace the TODO placeholder in `name`, or add `draft: true` to keep the entry off the site.',
  );
});

it('featured entries sort first, then entries by name', () => {
  const data = entrySchema.parse(entry({}));
  const projects = [
    { id: 'b', data: { ...data, name: 'Beta' } },
    { id: 'c', data: { ...data, name: 'Gamma', featured: true } },
    { id: 'a', data: { ...data, name: 'Alpha' } },
  ];
  assert.deepEqual(projects.sort(byFeaturedThenName).map(({ id }) => id), ['c', 'a', 'b']);
});
