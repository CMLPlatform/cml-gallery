import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { toEntryFile as githubEntry } from './fetch-github-projects.mjs';
import { toEntryFile as openalexEntry } from './fetch-openalex-records.mjs';
import { escapeMarkdown, normalizeRepoUrl } from './ingest-entries.mjs';

// Raw HTML, autolinks and links that Markdown would render live; each must end up as inert text.
const hostile = [
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)>',
  '<iframe src=javascript:alert(1)></iframe>',
  '[x](javascript:alert(1))',
  '![x](https://e.example/p.png)',
  '<javascript:alert(1)>',
  '<https://e.example>',
  '[x][r] [r]: javascript:alert(1)',
  String.raw`\<img src=x onerror=alert(1)>`,
  String.raw`a\\<b \[x](javascript:alert(1))`,
  // A GFM bare-URL autolink ends at `<`, so a backslash escape before it was swallowed into the link.
  'https://e.example<img src=x onerror=alert(1)>',
  'www.e.example<script>alert(1)</script>',
  'x@e.example<img src=x onerror=alert(1)>',
  '&#60;img src=x onerror=alert(1)&#62;',
];

// Each importer's draft body for one upstream text.
const bodies = (text) => [
  ['GitHub README', githubEntry({ name: 'r', full_name: 'o/r', description: 'd', topics: [] }, text)],
  ['OpenAlex abstract', openalexEntry({ title: 'T', doi: '10.5281/zenodo.1', type: 'dataset', abstract_inverted_index: { [text]: [0] } })],
].map(([source, file]) => [source, file.split('\n---\n')[1]]);

test('upstream text keeps no < or [ in a draft body', () => {
  for (const payload of hostile) {
    for (const [source, body] of bodies(payload)) assert.ok(!/[<[]/.test(body), `${source}: ${body}`);
  }
  assert.equal(escapeMarkdown(String.raw`a\<b [c] &amp;`), 'a&#92;&lt;b &#91;c] &amp;');
  const prose = 'See https://example.org/a_b?x=1&y=2 for snake_case & more.';
  for (const [, body] of bodies(prose)) assert.equal(body, `\n${prose}\n`);
});

test('draft bodies render without live markup through the site Markdown processor', async () => {
  // Astro's own dependency, so resolve it from there, as the build does.
  const fromAstro = createRequire(createRequire(import.meta.url).resolve('astro'));
  const { createSatteriMarkdownProcessor } = await import(pathToFileURL(fromAstro.resolve('@astrojs/markdown-satteri')));
  const markdown = await createSatteriMarkdownProcessor();
  for (const payload of hostile) {
    for (const [source, body] of bodies(payload)) {
      const { code } = await markdown.render(body);
      assert.ok(!/<(?:img|script|svg|iframe)\b|href="javascript:/i.test(code), `${source}: ${code}`);
    }
  }
});

test('repository URLs compare by owner and name', () => {
  for (const url of [
    'https://github.com/CMLPlatform/Tool',
    'https://www.github.com/cmlplatform/tool',
    'https://github.com/CMLPlatform/tool.git',
    'https://github.com/CMLPlatform/tool/',
    ' http://www.github.com/CMLPlatform/tool.git/ ',
  ]) {
    assert.equal(normalizeRepoUrl(url), 'https://github.com/cmlplatform/tool', url);
  }
  assert.equal(normalizeRepoUrl('https://gitlab.com/o/r.git'), 'https://gitlab.com/o/r');
  assert.equal(normalizeRepoUrl(''), null);
});
