import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse as parseYaml } from 'yaml';
import { entrySchema } from '../src/lib/entry.ts';
import { abstractText, main, toEntryFields, toEntryFile } from './fetch-openalex-records.mjs';
import { entryIdentity } from './ingest-entries.mjs';

const work = (over = {}) => ({
  id: 'https://openalex.org/W1',
  title: 'Global stocks of reclaimable copper',
  doi: 'https://doi.org/10.5281/ZENODO.1',
  type: 'dataset',
  authorships: [{ author: { display_name: 'Avery Example' } }, { author: {} }],
  abstract_inverted_index: { stocks: [1], Copper: [0] },
  ...over,
});

test('helpers', () => {
  assert.equal(abstractText({ world: [1], hello: [0] }), 'hello world');
  assert.equal(abstractText(null), '');
  assert.equal(entryIdentity('---\nname: x\ndoi: "10.5281/Zenodo.7"\n---\n').doi, '10.5281/zenodo.7');
  assert.equal(entryIdentity('---\nname: x\n---\n').doi, null);
});

test('a record becomes a schema-valid draft with a bare DOI and its type', () => {
  const f = toEntryFields(work());
  assert.equal(f.doi, '10.5281/zenodo.1');
  assert.equal(f.type, 'data');
  assert.deepEqual(f.authors, ['Avery Example']);
  assert.equal(toEntryFields(work({ type: 'software', authorships: [] })).authors[0], 'TODO: add author(s)');
  assert.match(toEntryFile(work()), /draft: true\n---\n\nCopper stocks\n$/);
  // the TODO summary keeps a draft from going live unreviewed
  assert.throws(() => entrySchema.parse({ ...toEntryFields(work()), draft: false }));
});

test('main drafts each new record once and skips known, declined and repeated ones', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    await writeFile(join(dir, 'listed.md'), '---\nname: Listed\ndoi: 10.5281/zenodo.2\n---\n');
    const skipFile = join(dir, 'skip.txt');
    await writeFile(skipFile, '10.5281/zenodo.3 # not a CML project\n');
    const works = async () => [
      work(),
      work({ doi: 'https://doi.org/10.5281/zenodo.2', title: 'Listed elsewhere' }),
      work({ doi: 'https://doi.org/10.5281/zenodo.3', title: 'Declined' }),
      work({ doi: 'https://doi.org/10.5281/zenodo.4' }), // a later version, same title
      work({ doi: 'https://doi.org/10.5281/zenodo.5', title: null }),
    ];
    const result = await main({ outDir: dir, skipFile, works, log: () => {} });
    assert.deepEqual(result, { written: 1, skipped: 3 });
    assert.deepEqual((await readdir(dir)).sort(), ['global-stocks-of-reclaimable-copper.md', 'listed.md', 'skip.txt']);
    assert.match(await readFile(join(dir, 'global-stocks-of-reclaimable-copper.md'), 'utf8'), /doi: "10.5281\/zenodo.1"/);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('main isolates malformed OpenAlex rows and writes a valid neighbor', async () => {
  const invalid = [
    { doi: 'not a DOI' },
    { authorships: 'not a list' },
    { abstract_inverted_index: { Copper: null } },
  ];
  for (const patch of invalid) {
    const dir = await mkdtemp(join(tmpdir(), 'oa-'));
    try {
      const logs = [];
      const result = await main({
        outDir: dir,
        skipFile: join(dir, 'none.txt'),
        works: async () => [
          work({ title: 'Malformed', doi: '10.5281/zenodo.6', ...patch }),
          work({ authorships: null }),
        ],
        log: (line) => logs.push(line),
      });
      assert.deepEqual(result, { written: 1, skipped: 1 });
      assert.ok(logs.some((line) => /skip/.test(line)));
      const file = await readFile(join(dir, 'global-stocks-of-reclaimable-copper.md'), 'utf8');
      const front = entrySchema.parse(parseYaml(file.split('\n---\n')[0].slice(4)));
      assert.equal(front.doi, '10.5281/zenodo.1');
      assert.deepEqual(front.authors, ['TODO: add author(s)']);
    } finally {
      await rm(dir, { recursive: true });
    }
  }
});

test('main reserves DOI and filename identities in preview and write modes', async () => {
  for (const dryRun of [true, false]) {
    const dir = await mkdtemp(join(tmpdir(), 'oa-'));
    try {
      await writeFile(join(dir, 'listed.mdx'), '---\n{ doi: "10.5281/ZENODO.9" }\n---\n');
      const logs = [];
      const result = await main({
        outDir: dir,
        skipFile: join(dir, 'none.txt'),
        dryRun,
        works: async () => [
          work({ title: 'Already listed', doi: 'https://doi.org/10.5281/zenodo.9' }),
          work(),
          work({ title: 'Repeated DOI', doi: '10.5281/zenodo.1' }),
          work({ title: '再生銅', doi: '10.5281/zenodo.4' }),
          work({ title: 'Path Collision', doi: '10.5281/zenodo.5' }),
          work({ title: 'Path-Collision', doi: '10.5281/zenodo.6' }),
        ],
        log: (line) => logs.push(line),
      });
      assert.deepEqual(result, { written: 3, skipped: 3 });
      assert.ok(logs.some((line) => /10\.5281\/zenodo\.1 \(an entry already has this DOI\)/.test(line)));
      if (dryRun) assert.equal(logs.filter((line) => /would write.*openalex-[a-f0-9]{16}\.md/.test(line)).length, 1);
      const files = (await readdir(dir)).sort();
      assert.deepEqual(files, dryRun
        ? ['listed.mdx']
        : ['global-stocks-of-reclaimable-copper.md', 'listed.mdx', files.find((file) => /^openalex-[a-f0-9]{16}\.md$/.test(file)), 'path-collision.md']);
    } finally {
      await rm(dir, { recursive: true });
    }
  }
});

test('OpenAlex rows with malformed scalar fields do not hide a matching valid title', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    const result = await main({
      outDir: dir,
      skipFile: join(dir, 'none.txt'),
      works: async () => [
        work({ title: { toString: null }, doi: '10.5281/zenodo.4' }),
        work({ abstract_inverted_index: { Copper: null } }),
        work(),
      ],
      log: () => {},
    });
    assert.deepEqual(result, { written: 1, skipped: 2 });
    assert.deepEqual(await readdir(dir), ['global-stocks-of-reclaimable-copper.md']);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('Unicode-only titles keep a stable filename across versions and runs', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    const options = { outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {} };
    const title = 'é再生銅';
    const first = work({ title, doi: '10.5281/zenodo.4' });
    const nextVersion = work({ title: title.normalize('NFD'), doi: '10.5281/zenodo.8' });
    assert.deepEqual(await main({ ...options, works: async () => [first, nextVersion] }), { written: 1, skipped: 1 });
    assert.deepEqual(await main({ ...options, works: async () => [nextVersion] }), { written: 0, skipped: 1 });
    const files = await readdir(dir);
    assert.equal(files.length, 1);
    assert.match(files[0], /^openalex-[a-f0-9]{16}\.md$/);
    const file = await readFile(join(dir, files[0]), 'utf8');
    assert.equal(entrySchema.parse(parseYaml(file.split('\n---\n')[0].slice(4))).name, title);
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('main propagates provider and filesystem failures instead of treating them as bad rows', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    await assert.rejects(main({ outDir: dir, works: async () => { throw new Error('provider unavailable'); } }), /provider unavailable/);
    await assert.rejects(main({ outDir: dir, skipFile: dir, works: async () => [], log: () => {} }), {
      code: 'EISDIR',
    });
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('a truncated abstract retains valid Unicode after writing', () => {
  const abstract = 'a'.repeat(598) + '😀x';
  const draft = toEntryFile(work({ abstract_inverted_index: { [abstract]: [0] } }));
  assert.ok(draft.isWellFormed());
  assert.equal(draft.split('\n---\n')[1].trim(), 'a'.repeat(598) + '…');
});

test('OpenAlex leaves nested and custom-slug projects in control of their routes', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    await mkdir(join(dir, 'nested-project'));
    await writeFile(join(dir, 'nested-project', 'index.md'), '---\ndoi: 10.5281/zenodo.100\n---\n');
    await writeFile(join(dir, 'listed.mdx'), '---\nslug: custom-project\ndoi: 10.5281/zenodo.101\n---\n');
    const result = await main({
      outDir: dir,
      skipFile: join(dir, 'none.txt'),
      works: async () => [
        work({ title: 'Nested Project' }),
        work({ title: 'Custom Project', doi: '10.5281/zenodo.2' }),
        work({ title: 'New Project', doi: '10.5281/zenodo.3' }),
      ],
      log: () => {},
    });
    assert.deepEqual(result, { written: 1, skipped: 2 });
    assert.deepEqual((await readdir(dir)).sort(), ['listed.mdx', 'nested-project', 'new-project.md']);
  } finally {
    await rm(dir, { recursive: true });
  }
});

const firstPage = Array.from({ length: 100 }, (_, index) => {
  const number = index + 1;
  return work({ id: `https://openalex.org/W${number}`, doi: `10.5281/zenodo.${number}` });
});

test('OpenAlex retrieves all pages without an API key', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    const pages = [];
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      const params = new URL(url).searchParams;
      assert.equal(params.has('cursor'), false);
      assert.equal(params.has('api_key'), false);
      assert.equal(new Headers(options.headers).has('Authorization'), false);
      assert.equal(params.get('per_page'), '100');
      const page = params.get('page');
      pages.push(page);
      assert.ok(pages.length <= 2);
      const results = page === '1' ? firstPage
        : [work({ id: 'https://openalex.org/W101', title: 'On the second page', doi: '10.5281/zenodo.101' })];
      return Response.json({ meta: { count: 101 }, results });
    });
    const result = await main({ outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {} });
    assert.deepEqual(pages, ['1', '2']);
    assert.deepEqual(result, { written: 2, skipped: 99 });
    assert.ok((await readdir(dir)).includes('on-the-second-page.md'));
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('OpenAlex rejects invalid, incomplete, oversized, and repeated pages without writing drafts', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    const options = { outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {} };
    for (const [first, second, message] of [
      [{ meta: { count: 1 }, results: null }, null, /invalid response on page 1/],
      [{ meta: { count: 101 }, results: [work()] }, null, /incomplete results on page 1/],
      [{ meta: { count: 10001 }, results: [] }, null, /10000-result limit/],
      [{ meta: { count: 101 }, results: firstPage },
        Response.json({ meta: { count: 102 }, results: [work(), work()] }), /result count changed on page 2/],
      [{ meta: { count: 101 }, results: firstPage },
        new Response('provider unavailable', { status: 502 }), /OpenAlex 502 on page 2/],
      [{ meta: { count: 101 }, results: firstPage },
        Response.json({ meta: { count: 101 }, results: [firstPage.at(-1)] }), /repeated a work on page 2/],
    ]) {
      let calls = 0;
      t.mock.method(globalThis, 'fetch', async () => ++calls === 1 ? Response.json(first) : second);
      await assert.rejects(main(options), message);
      assert.deepEqual(await readdir(dir), []);
      t.mock.restoreAll();
    }
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('Zenodo GitHub releases match the listed repo and draft once per unlisted repo', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  try {
    await writeFile(join(dir, 'tool.md'), '---\nname: Tool\ndoi: 10.5281/zenodo.100\nlinks:\n  repo: https://github.com/CMLPlatform/tool\n---\n');
    const release = (n, title) => work({ id: `https://openalex.org/W${n}`, doi: `https://doi.org/10.5281/zenodo.${n}`, title, type: 'software' });
    const listed = await main({
      outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {},
      works: async () => [release(101, 'CMLPlatform/tool: v1.0.0'), release(102, 'CMLPlatform/tool: v1.1.0')],
    });
    assert.deepEqual(listed, { written: 0, skipped: 2 });
    const unlisted = await main({
      outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {},
      works: async () => [release(201, 'CMLPlatform/other: v2.0.0'), release(202, 'CMLPlatform/other: v1.0.0')],
    });
    assert.deepEqual(unlisted, { written: 1, skipped: 1 });
    assert.deepEqual((await readdir(dir)).sort(), ['cmlplatform-other.md', 'tool.md']);
    await writeFile(join(dir, 'skip.txt'), 'CMLPlatform/declined\n');
    const declined = await main({
      outDir: dir, skipFile: join(dir, 'skip.txt'), log: () => {},
      works: async () => [release(301, 'CMLPlatform/declined: v1.0.0')],
    });
    assert.deepEqual(declined, { written: 0, skipped: 1 });
  } finally {
    await rm(dir, { recursive: true });
  }
});

test('only versioned software titles count as GitHub releases', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  t.after(() => rm(dir, { recursive: true }));
  const record = (n, title, type) => work({ id: `https://openalex.org/W${n}`, doi: `https://doi.org/10.5281/zenodo.${n}`, title, type });
  const lines = [];
  const result = await main({
    outDir: dir, skipFile: join(dir, 'none.txt'), log: (line) => lines.push(line),
    works: async () => [
      record(401, 'A/B: something', 'dataset'),
      record(402, 'A/B: something else', 'dataset'),
      record(403, 'Owner/tool: v2.0.0', 'software'),
      record(404, 'Owner/tool: v1.0.0', 'software'),
      record(405, 'Owner/notes: draft', 'software'),
    ],
  });
  assert.deepEqual(result, { written: 4, skipped: 1 });
  assert.deepEqual((await readdir(dir)).sort(), ['a-b-something-else.md', 'a-b-something.md', 'owner-notes-draft.md', 'owner-tool.md']);
  const tool = parseYaml((await readFile(join(dir, 'owner-tool.md'), 'utf8')).split('---\n')[1]);
  assert.equal(tool.doi, '10.5281/zenodo.403'); // the first listed, newest, wins
  assert.deepEqual(tool.links, { repo: 'https://github.com/Owner/tool' });
  assert.equal(parseYaml((await readFile(join(dir, 'a-b-something.md'), 'utf8')).split('---\n')[1]).links, undefined);
  assert.ok(lines.includes('  skip  10.5281/zenodo.404 (a newer release of Owner/tool is drafted in this run)'), lines.join('\n'));
});

test('main pages OpenAlex with a request timeout', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  t.after(() => rm(dir, { recursive: true }));
  const signals = [];
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(new URL(url).hostname, 'api.openalex.org');
    signals.push(opts?.signal);
    return Response.json({ meta: { count: 1 }, results: [work()] });
  });
  assert.deepEqual(await main({ outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {} }), { written: 1, skipped: 0 });
  assert.equal(signals.length, 1);
  assert.ok(signals[0] instanceof AbortSignal);
});

test('a timed-out OpenAlex request names its URL', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'oa-'));
  t.after(() => rm(dir, { recursive: true }));
  t.mock.method(globalThis, 'fetch', async () => {
    throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  });
  await assert.rejects(main({ outDir: dir, skipFile: join(dir, 'none.txt'), log: () => {} }), /OpenAlex request timed out after 30 s: https:\/\/api\.openalex\.org\/works\?.*page=1/);
});
