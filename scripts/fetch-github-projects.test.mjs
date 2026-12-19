import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse as parseYaml } from 'yaml';
import { entrySchema } from '../src/lib/entry.ts';
import {
  absentOn404,
  bareDoi,
  main,
  parseCitationCff,
  parseCodemeta,
  parseSkipList,
  readmeExcerpt,
  slugify,
  toEntryFields,
  toEntryFile,
  truncate,
} from './fetch-github-projects.mjs';
import { entryIdentity, existingIdentities } from './ingest-entries.mjs';

const repo = (over = {}) => ({
  name: 'R9lab',
  private: false,
  full_name: 'CMLPlatform/r9lab',
  description: 'Product disassembly data platform',
  topics: ['cml-showcase', 'fair'],
  html_url: 'https://github.com/CMLPlatform/r9lab',
  homepage: '',
  ...over,
});
const named = (name, over = {}) =>
  repo({ name, full_name: `CMLPlatform/${name}`, html_url: `https://github.com/CMLPlatform/${name}`, ...over });

test('pure helpers', () => {
  assert.equal(slugify('Material Flow Explorer!'), 'material-flow-explorer');
  assert.equal(slugify('--R9lab--'), 'r9lab');
  assert.equal(truncate('hello world', 5), 'hell…');
  assert.equal(truncate('hi', 5), 'hi');
  assert.equal(truncate('abc😀xy', 5), 'abc…');
  assert.equal(truncate('ab😀xyz', 5), 'ab😀…');
  assert.equal(
    readmeExcerpt('# Title\n\n![badge](x.png)\n\n```\ncode\n```\n\nReal text here.\n\nSecond para.'),
    'Real text here.',
  );
  assert.deepEqual(parseSkipList('# c\nCMLPlatform/Old  # gone\n\n'), new Set(['cmlplatform/old']));
  assert.equal(
    entryIdentity('---\nname: x\nlinks:\n  repo: "https://github.com/CMLPlatform/r9lab/"\n---\n').repo,
    'https://github.com/cmlplatform/r9lab',
  );
  assert.equal(entryIdentity('---\nname: x\n---\n').repo, null);
});

test('the excerpt skips linked badges, tilde fences and plain link lines', () => {
  const badges = '[![CI](https://x/ci.svg)](https://x/ci) [![Cov](https://x/cov.svg)](https://x/cov)';
  assert.equal(readmeExcerpt(`# T\n\n${badges}\n\n~~~\ncode\n~~~\n\n[Docs](https://x/docs)\n\nReal text.`), 'Real text.');
  assert.equal(readmeExcerpt('See [the docs](https://x/docs) for more.'), 'See [the docs](https://x/docs) for more.');
  assert.equal(readmeExcerpt('~~~md\n```js\nx\n~~~\n\nReal text.'), 'Real text.');
});

test('the excerpt skips reference-style badges and URLs with parentheses', () => {
  const refs = '[![CI][ci-badge]][ci] ![Cov][cov]\n\n[ci-badge]: https://x/ci.svg';
  assert.equal(readmeExcerpt(`${refs}\n\nReal text.`), 'Real text.');
  assert.equal(readmeExcerpt('[![W](https://x/w_(a).svg)](https://x/w_(a))\n\nReal text.'), 'Real text.');
  assert.equal(readmeExcerpt('See [a][b] for more.'), 'See [a][b] for more.');
});

test('badge matching stays fast on crafted lines', () => {
  // the first is CodeQL's backtracking input, which took seconds with an earlier pattern
  for (const line of [`[]()${'[[]()'.repeat(28)}x`, '[a]('.repeat(5000), '[a]['.repeat(5000), `[a](${'(b'.repeat(5000)}`]) {
    const start = performance.now();
    readmeExcerpt(line);
    assert.ok(performance.now() - start < 100, line.slice(0, 8));
  }
});

test('a repo link is found in a file with Windows line endings', () => {
  assert.equal(
    entryIdentity('---\r\nname: x\r\nlinks:\r\n  repo: https://github.com/CMLPlatform/r9lab\r\n---\r\n').repo,
    'https://github.com/cmlplatform/r9lab',
  );
});

test('a draft is flagged, strips the marker topic and passes the schema', () => {
  const file = toEntryFile(repo(), 'body');
  assert.match(file, /^draft: true$/m);
  assert.match(file, /"fair"/);
  assert.doesNotMatch(file, /cml-showcase/);
});

test('emitted drafts round-trip through YAML and entry validation', () => {
  for (const [topics, html_url, tags, links] of [
    [['cml-showcase'], 'https://github.com/example/tool', [], { repo: 'https://github.com/example/tool' }],
    [['cml-showcase', 'open-data'], undefined, ['open-data'], {}],
    [[], undefined, [], {}],
  ]) {
    const file = toEntryFile(named('tool', { topics, html_url }), 'Example body');
    const front = entrySchema.parse(parseYaml(file.split('\n---\n')[0].slice(4)));
    assert.deepEqual(front.tags, tags);
    assert.deepEqual(front.links, links);
    assert.equal(front.draft, true);
  }
});

test('a homepage without a scheme is dropped, not written as an invalid URL', () => {
  assert.equal(toEntryFields(repo({ homepage: 'cml.example.org' })).links.demo, undefined);
  assert.equal(
    toEntryFields(repo({ homepage: 'https://cml.example.org' })).links.demo,
    'https://cml.example.org',
  );
});

test('a TODO placeholder only passes while the entry is a draft', () => {
  const fields = toEntryFields(repo());
  const published = entrySchema.safeParse({ ...fields, draft: false });
  assert.equal(published.success, false);
  assert.deepEqual(
    published.error.issues.map((i) => i.path.join('.')),
    ['authors'],
  );
});

test('main skips linked, listed, existing and invalid repos and writes the rest', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  try {
    const skipFile = join(dir, 'skip.txt');
    await writeFile(skipFile, 'CMLPlatform/declined\n');
    // Linked by URL under another file name, in its own folder, as the content glob allows.
    await mkdir(join(dir, 'r9lab'));
    await writeFile(
      join(dir, 'r9lab', 'index.md'),
      '---\nlinks:\n  repo: https://github.com/cmlplatform/R9lab\n---\n',
    );
    await writeFile(join(dir, 'taken.mdx'), 'hand-written');
    const logs = [];
    const result = await main({
      outDir: dir,
      skipFile,
      fetchRepos: async () => [
        repo(),
        named('declined'),
        named('taken'),
        named('bad-tag', { topics: ['contains a space'] }),
        named('pycirk'),
      ],
      readme: async () => '# pycirk\n\nCircular economy scenarios.',
      repoFile: async () => null,
      log: (line) => logs.push(line),
    });
    assert.deepEqual(result, { written: 1, skipped: 4 });
    assert.deepEqual((await readdir(dir)).sort(), ['pycirk.md', 'r9lab', 'skip.txt', 'taken.mdx']);
    assert.ok(logs.some((l) => /bad-tag \(draft fails the schema: tags/.test(l)));
    assert.equal(await readFile(join(dir, 'taken.mdx'), 'utf8'), 'hand-written');
    assert.match(await readFile(join(dir, 'pycirk.md'), 'utf8'), /Circular economy scenarios\./);
  } finally {
    await rm(dir, { recursive: true });
  }
});

const CFF = `cff-version: 1.2.0
message: If you use this software, please cite it as below.
authors:
  - family-names: Lierde
    given-names: Simon
    name-particle: van
    affiliation: "CML, Leiden University"
  - name: "CML Leiden"
title: R9lab
doi: 10.5281/zenodo.1234567 # concept DOI
preferred-citation:
  type: article
  authors:
    - family-names: Someone
  doi: "10.1016/j.paper.2026.1"
`;

const CODEMETA = JSON.stringify({
  '@context': 'https://w3id.org/codemeta/3.0',
  author: [{ '@type': 'Person', givenName: 'Ann', familyName: 'Bee' }, { name: 'CML Leiden' }],
  identifier: 'https://doi.org/10.5281/zenodo.7654321',
});

test('citation files give authors and the top-level DOI', () => {
  assert.deepEqual(parseCitationCff(CFF), {
    authors: ['Simon van Lierde', 'CML Leiden'],
    doi: '10.5281/zenodo.1234567',
  });
  assert.deepEqual(parseCitationCff('authors: ['), { authors: [] });
  assert.deepEqual(parseCitationCff(`
doi: { toString: null }
authors:
  - given-names: { toString: null }
    family-names: Example
  - name: { toString: null }
  - name: Example Research Group
`), { authors: ['Example', 'Example Research Group'], doi: undefined });
  assert.deepEqual(parseCodemeta(CODEMETA), {
    authors: ['Ann Bee', 'CML Leiden'],
    doi: '10.5281/zenodo.7654321',
  });
  assert.deepEqual(parseCodemeta('{ not json'), { authors: [] });
  assert.equal(bareDoi('https://doi.org/10.5281/zenodo.1'), '10.5281/zenodo.1');
  assert.equal(bareDoi('none'), undefined);
});

test('the SPDX licence is kept, NOASSERTION is not', () => {
  assert.equal(toEntryFields(repo({ license: { spdx_id: 'MIT' } })).license, 'MIT');
  assert.equal(toEntryFields(repo({ license: { spdx_id: 'NOASSERTION' } })).license, undefined);
  assert.equal(toEntryFields(repo({ license: null })).license, undefined);
});

for (const text of ["null", "[]", "42", '"metadata"']) {
  test(`CodeMeta root ${text} leaves the draft author placeholder`, () => {
    assert.deepEqual(parseCodemeta(text), { authors: [] });
  });
}

test("CodeMeta ignores malformed authors and contribution roles without losing people or DOI", () => {
  const author = [
    null,
    42,
    { name: {} },
    ' \t ',
    { name: ' \t ' },
    { givenName: ' ', familyName: '\n' },
    { name: ' ', givenName: ' Ada ', familyName: ' Example ' },
    { givenName: {}, familyName: [] },
    { "@type": "Person", givenName: "Ann", familyName: "Bee" },
    "Example Research Group",
  ];
  for (const type of ["Role", "https://schema.org/Role", "http://schema.org/Role", ["Thing", "Role"]]) {
    for (const key of ["type", "@type"]) author.push({ [key]: type, name: "Software contribution" });
  }
  const record = { author, identifier: "https://doi.org/10.5281/zenodo.7654321" };
  assert.deepEqual(parseCodemeta(JSON.stringify(record)), {
    authors: ["Ada Example", "Ann Bee", "Example Research Group"],
    doi: "10.5281/zenodo.7654321",
  });
});

for (const broken of ["null", '{"author":[null]}', '{"identifier":{"value":{"toString":null}}}']) {
  test(`main imports the next repository after malformed CodeMeta ${broken}`, async () => {
    const dir = await mkdtemp(join(tmpdir(), "ingest-"));
    try {
      const result = await main({
        outDir: dir,
        skipFile: join(dir, "none.txt"),
        fetchRepos: async () => [named("broken"), named("valid")],
        readme: async () => "",
        repoFile: async (fullName, path) =>
          path === "CITATION.cff" ? null : fullName.endsWith("/broken") ? broken : CODEMETA,
        log: () => {},
      });
      assert.deepEqual(result, { written: 2, skipped: 0 });
      assert.match(await readFile(join(dir, "broken.md"), "utf8"), /TODO: add author/);
      const valid = await readFile(join(dir, "valid.md"), "utf8");
      assert.match(valid, /- "Ann Bee"/);
      assert.match(valid, /^doi: "10\.5281\/zenodo\.7654321"$/m);
      assert.match(valid, /^draft: true$/m);
    } finally {
      await rm(dir, { recursive: true });
    }
  });
}

test('absentOn404 maps 404 to null and rethrows anything else', async () => {
  const fail = (status) => Promise.reject(Object.assign(new Error('x'), { status }));
  assert.equal(await absentOn404(fail(404)), null);
  await assert.rejects(absentOn404(fail(403)), /x/);
});

test('main fills authors and DOI from CITATION.cff, else codemeta.json', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  try {
    const files = {
      'CMLPlatform/cited/CITATION.cff': CFF,
      'CMLPlatform/cited/codemeta.json': CODEMETA, // CITATION.cff wins
      'CMLPlatform/meta/codemeta.json': CODEMETA,
    };
    const asked = [];
    await main({
      outDir: dir,
      skipFile: join(dir, 'none.txt'),
      fetchRepos: async () => [named('cited', { license: { spdx_id: 'MIT' } }), named('meta'), named('bare')],
      readme: async () => '',
      repoFile: async (fullName, path) => {
        asked.push(`${fullName}/${path}`);
        return files[`${fullName}/${path}`] ?? null;
      },
      log: () => {},
    });
    assert.ok(!asked.includes('CMLPlatform/cited/codemeta.json'));
    const cited = await readFile(join(dir, 'cited.md'), 'utf8');
    assert.match(cited, /authors:\n {2}- "Simon van Lierde"\n {2}- "CML Leiden"\n/);
    assert.match(cited, /^license: "MIT"$/m);
    assert.match(cited, /^doi: "10\.5281\/zenodo\.1234567"$/m);
    const meta = await readFile(join(dir, 'meta.md'), 'utf8');
    assert.match(meta, /- "Ann Bee"/);
    assert.match(meta, /^doi: "10\.5281\/zenodo\.7654321"$/m);
    const bare = await readFile(join(dir, 'bare.md'), 'utf8');
    assert.match(bare, /TODO: add author/);
    assert.doesNotMatch(bare, /^doi:/m);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('main fails when a citation file cannot be fetched', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  try {
    await assert.rejects(
      main({
        outDir: dir,
        skipFile: join(dir, 'none.txt'),
        fetchRepos: async () => [repo({ html_url: 'https://github.com/CMLPlatform/other' })],
        readme: async () => '',
        repoFile: () => Promise.reject(Object.assign(new Error('GitHub 403'), { status: 403 })),
        log: () => {},
      }),
      /GitHub 403/,
    );
    assert.deepEqual(await readdir(dir), []);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('main reserves exact repository, DOI and filename identities in preview and write modes', async () => {
  for (const dryRun of [true, false]) {
    const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
    try {
      await writeFile(join(dir, 'listed.mdx'), '---\n{ doi: 10.5281/ZENODO.7, links: { repo: "https://github.com/CMLPlatform/old.git/" } }\n---\n');
      const logs = [];
      const result = await main({
        outDir: dir,
        skipFile: join(dir, 'none.txt'),
        dryRun,
        fetchRepos: async () => [
          named('old'),
          named('listed-doi'),
          named('first'),
          named('different-url', { html_url: 'https://github.com/CMLPlatform/first.git/' }),
          named('repeated-doi'),
          named('same_path'),
          named('same-path'),
        ],
        readme: async () => '',
        repoFile: async (name, path) => path === 'CITATION.cff'
          ? new Map([
            ['CMLPlatform/listed-doi', 'doi: 10.5281/zenodo.7'],
            ['CMLPlatform/first', 'doi: 10.5281/ZENODO.8'],
            ['CMLPlatform/repeated-doi', 'doi: 10.5281/zenodo.8'],
          ]).get(name) ?? null
          : null,
        log: (line) => logs.push(line),
      });
      assert.deepEqual(result, { written: 2, skipped: 5 });
      assert.ok(logs.some((line) => /skip  old.*already links/.test(line)));
      assert.ok(logs.some((line) => /skip  repeated-doi.*already has this DOI/.test(line)));
      assert.deepEqual((await readdir(dir)).sort(), dryRun ? ['listed.mdx'] : ['first.md', 'listed.mdx', 'same-path.md']);
    } finally {
      await rm(dir, { recursive: true });
    }
  }
});

test('main propagates a filesystem failure reading the skip list', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  try {
    await assert.rejects(main({ outDir: dir, skipFile: dir, fetchRepos: async () => [], log: () => {} }), {
      code: 'EISDIR',
    });
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('main skips malformed GitHub rows without hiding a valid neighbor', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  try {
    assert.deepEqual(await main({
      outDir: dir,
      skipFile: join(dir, 'none.txt'),
      fetchRepos: async () => [
        null,
        repo({ name: {} }),
        repo({ full_name: null }),
        repo({ topics: {} }),
        repo({ description: { toString: null } }),
        repo({ homepage: { toString: null } }),
        repo(),
      ],
      readme: async () => '',
      repoFile: async () => null,
      log: () => {},
    }), { written: 1, skipped: 6 });
    assert.deepEqual(await readdir(dir), ['r9lab.md']);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('GitHub drafts skip existing Astro slugs and equivalent DOI URLs', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  t.after(() => rm(dir, { recursive: true }));
  await mkdir(join(dir, 'Nested Project'));
  await writeFile(join(dir, 'Nested Project', 'index.mdx'), 'Existing project');
  await writeFile(join(dir, 'existing.md'), '---\nslug: assigned-slug\ndoi: 10.5281/example(copy)\n---\n');

  const result = await main({
    outDir: dir,
    skipFile: join(dir, 'skip.txt'),
    fetchRepos: async () => [named('nested-project'), named('assigned-slug'), named('same-doi'), named('new-project')],
    repoFile: async (name, path) => name.endsWith('/same-doi') && path === 'CITATION.cff'
      ? 'doi: https://doi.org/10.5281/example%28copy%29'
      : null,
    readme: async () => '',
    log: () => {},
  });

  assert.deepEqual(result, { written: 1, skipped: 3 });
  assert.deepEqual((await readdir(dir)).sort(), ['Nested Project', 'existing.md', 'new-project.md']);
});

test('a citation DOI in the skip list also suppresses its GitHub repository', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  try {
    const skipFile = join(dir, 'skip.txt');
    await writeFile(skipFile, '10.5281/ZENODO.42 # declined\n');
    assert.deepEqual(await main({
      outDir: dir,
      skipFile,
      fetchRepos: async () => [repo()],
      repoFile: async () => 'doi: https://doi.org/10.5281/zenodo.42',
      readme: async () => assert.fail('Declined repositories do not need a README'),
      log: () => {},
    }), { written: 0, skipped: 1 });
    assert.deepEqual(await readdir(dir), ['skip.txt']);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('nested entries are scanned, including under directories ending in .md', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  try {
    const nested = join(dir, 'archive.md');
    await mkdir(nested);
    await writeFile(join(nested, 'index.mdx'), '---\ndoi: 10.5281/zenodo.42\n---\n');
    const { dois } = await existingIdentities(dir);
    assert.deepEqual(dois, new Set(['10.5281/zenodo.42']));
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('GitHub rejects malformed and incomplete repository search responses', async (t) => {
  for (const [body, message] of [
    [{ total_count: 1 }, /invalid repository search response/],
    [{ incomplete_results: true, items: [] }, /repository search returned incomplete results/],
  ]) {
    t.mock.method(globalThis, 'fetch', async () => Response.json(body));
    await assert.rejects(main({ log: () => {} }), message);
    t.mock.restoreAll();
  }
});

test('a whitespace-only repository description falls back to the name', () => {
  assert.equal(toEntryFields(named('Example', { description: ' \t ' })).summary, 'Example');
});

test('GitHub search fetches the next page before drafting', async (t) => {
  const first = Array.from({ length: 100 }, (_, i) => named(`example-${i}`));
  const last = named('last-example');
  const pages = [];
  t.mock.method(globalThis, 'fetch', async (request) => {
    const url = new URL(request);
    assert.equal(url.pathname, '/search/repositories');
    assert.equal(url.searchParams.get('q'), 'org:CMLPlatform topic:cml-showcase is:public');
    assert.equal(url.searchParams.get('per_page'), '100');
    const page = Number(url.searchParams.get('page') ?? '1');
    assert.ok(page === 1 || page === 2);
    pages.push(page);
    return Response.json({ total_count: 101, incomplete_results: false, items: page === 1 ? first : [last] });
  });
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  t.after(() => rm(dir, { recursive: true }));
  const result = await main({
    outDir: dir,
    skipFile: join(dir, 'none.txt'),
    dryRun: true,
    readme: async () => '',
    repoFile: async () => null,
    log: () => {},
  });
  assert.deepEqual(pages, [1, 2]);
  assert.deepEqual(result, { written: 101, skipped: 0 });
});

test('GitHub search rejects truncated or changing pages before reading draft metadata', async (t) => {
  const first = Array.from({ length: 100 }, (_, i) => named(`example-${i}`));
  const page = (total_count, items) => ({ total_count, incomplete_results: false, items });
  for (const [responses, error] of [
    [[page(2, [first[0]])], /incomplete results on page 1/],
    [[page(1001, first)], /above the 1000-result limit/],
    [[page(101, first), page(102, [named('next')])], /result count changed on page 2/],
    [[page(101, first), page(101, [first[0]])], /repeated a repository on page 2/],
  ]) {
    let calls = 0;
    t.mock.method(globalThis, 'fetch', async () => Response.json(responses[calls++]));
    await assert.rejects(main({
      dryRun: true,
      repoFile: () => assert.fail('Do not read draft metadata for a partial search'),
      log: () => {},
    }), error);
    assert.equal(calls, responses.length);
    t.mock.restoreAll();
  }
});

test('GitHub drafts only confirmed public repositories', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ingest-'));
  t.after(() => rm(dir, { recursive: true }));
  const items = [
    named('private', { private: true }),
    named('unknown', { private: undefined }),
    named('internal', { visibility: 'internal' }),
    named('visible', { visibility: 'public' }),
  ];
  let query;
  t.mock.method(globalThis, 'fetch', async (request) => {
    const url = new URL(request);
    assert.equal(url.pathname, '/search/repositories');
    query = url.searchParams.get('q');
    return Response.json({ total_count: items.length, incomplete_results: false, items });
  });
  const result = await main({
    outDir: dir,
    skipFile: join(dir, 'none.txt'),
    repoFile: async (name) => {
      assert.equal(name, 'CMLPlatform/visible');
      return null;
    },
    readme: async (name) => {
      assert.equal(name, 'CMLPlatform/visible');
      return 'A public project description.';
    },
    log: () => {},
  });
  assert.match(query, /\bis:public\b/);
  assert.deepEqual(result, { written: 1, skipped: 3 });
  assert.deepEqual(await readdir(dir), ['visible.md']);
});

// The same payloads as the OpenAlex importer test.
const hostile = [
  '<img src=x onerror=alert(1)>',
  '<svg onload=alert(1)>',
  '<iframe src=javascript:alert(1)></iframe>',
  '[x](javascript:alert(1))',
  '<javascript:alert(1)>',
  '[x][r] [r]: javascript:alert(1)',
  String.raw`\<img src=x onerror=alert(1)>`,
];
const unescaped = (body) => /(?:^|[^\\])(?:\\\\)*[<[]/.test(body);

test('a README excerpt becomes inert text in the draft body', () => {
  for (const payload of hostile) {
    const body = toEntryFile(repo(), payload).split('\n---\n')[1];
    assert.ok(!unescaped(body), body);
  }
});

test('a CITATION.cff DOI given only under identifiers is read', () => {
  const cff = (identifiers) => `cff-version: 1.2.0\ntitle: x\nidentifiers: ${JSON.stringify(identifiers)}\n`;
  assert.equal(parseCitationCff(cff([{ type: 'url', value: 'https://x' }, { type: 'doi', value: 'https://doi.org/10.5281/ZENODO.9' }])).doi, '10.5281/zenodo.9');
  assert.equal(parseCitationCff(cff([{ type: 'doi', value: '10.5281/zenodo.8' }])).doi, '10.5281/zenodo.8');
  assert.equal(parseCitationCff(`doi: 10.5281/zenodo.1\n${cff([{ type: 'doi', value: '10.5281/zenodo.2' }])}`).doi, '10.5281/zenodo.1');
  for (const identifiers of [null, 'doi', [null, { type: 'doi' }, { type: 'doi', value: 7 }]]) {
    assert.equal(parseCitationCff(cff(identifiers)).doi, undefined);
  }
});

test('existing identities name an unreadable entry and skip templates for slugs', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'ids-'));
  t.after(() => rm(dir, { recursive: true }));
  await writeFile(join(dir, '_TEMPLATE.md'), '---\nname: Template\ndoi: 10.5281/zenodo.1\n---\n');
  await writeFile(join(dir, 'real.md'), '---\nname: Real\n---\n');
  const { dois, slugs } = await existingIdentities(dir);
  assert.deepEqual([...slugs], ['real']);
  assert.deepEqual([...dois], ['10.5281/zenodo.1']); // a template still claims its DOI
  await writeFile(join(dir, 'broken.md'), '---\nname: [unclosed\n---\n');
  await assert.rejects(existingIdentities(dir), /broken\.md/);
});

test('main drafts a repo through the real GitHub client when its README is absent', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'gh-'));
  t.after(() => rm(dir, { recursive: true }));
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const path = new URL(url).pathname;
    requests.push({ path, signal: opts?.signal });
    if (path === '/search/repositories') return Response.json({ total_count: 1, incomplete_results: false, items: [repo()] });
    return new Response('Not Found', { status: 404 });
  });
  const result = await main({ outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {} });
  assert.deepEqual(result, { written: 1, skipped: 0 });
  assert.match(await readFile(join(dir, 'r9lab.md'), 'utf8'), /_No description available/);
  assert.ok(requests.some(({ path }) => path === '/repos/CMLPlatform/r9lab/readme'));
  for (const { path, signal } of requests) assert.ok(signal instanceof AbortSignal, path);
});
