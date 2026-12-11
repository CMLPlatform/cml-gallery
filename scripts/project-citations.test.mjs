import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { projectCitation } from '../src/lib/project-citations.ts';
import { collectCitations } from './project-citations.mjs';

const run = promisify(execFile);
const software = { id: 'tool', type: 'software', doi: '10.1234/Tool', links: {} };
const data = { id: 'data', type: 'data', doi: '10.1234/data', links: {} };
const lookup = (source, type = 'software', url) => ({
  schema_version: 1,
  citation: { format: 'csl-json', text: JSON.stringify([{
    id: 'cite-key', type, title: 'Reviewed title', author: [{ literal: 'Example team' }],
    DOI: source, URL: url, abstract: 'Not for redistribution',
  }]) },
});

test('refreshes software, datasets and repository-only projects without copying source abstracts', async () => {
  const repo = { id: 'repo', type: 'software', links: { repo: 'https://github.com/example/tool/' } };
  const { next, failed } = await collectCitations([software, data, repo], {}, async (source) =>
    lookup(source.startsWith('http') ? undefined : source, source === data.doi ? 'dataset' : 'software'), () => {});
  assert.equal(failed, 0);
  assert.deepEqual(Object.keys(next), ['data', 'repo', 'tool']);
  assert.equal(next.tool.citation.DOI, '10.1234/tool');
  assert.equal(next.data.citation.type, 'dataset');
  assert.equal(next.repo.source, 'https://github.com/example/tool');
  assert.ok(!('abstract' in next.tool.citation));
});

test('keeps only matching prior snapshots when a source fails or returns the wrong artifact', async () => {
  const prior = { tool: { source: '10.1234/old-tool', citation: {} }, data: { source: data.doi, citation: { title: 'Existing dataset' } } };
  const { next, failed } = await collectCitations([software, data], prior, async () => lookup('10.1234/unrelated'), () => {});
  assert.equal(failed, 2);
  assert.equal(projectCitation(next, software.id, software), undefined);
  assert.deepEqual(projectCitation(next, data.id, data), prior.data.citation);
});

test('does not replace a reviewed repository citation with a different repository root', async () => {
  const repo = { id: 'tool', type: 'software', links: { repo: 'https://github.com/example/tool/' } };
  const existing = { tool: { source: 'https://github.com/example/tool', citation: { title: 'Reviewed tool' } } };
  const messages = [];
  const { next, failed } = await collectCitations(
    [repo], existing,
    async () => lookup(undefined, 'software', 'https://github.com/example/different-tool'),
    (message) => messages.push(message),
  );
  assert.equal(failed, 1);
  assert.deepEqual(next.tool, existing.tool);
  assert.match(messages[0], /citation repository URL differs/);
});

test('accepts repository citations with matching, absent or inconclusive URL evidence', async (t) => {
  const repo = { id: 'tool', type: 'software', links: { repo: 'https://github.com/example/tool/' } };
  for (const [label, url] of [
    ['exact root', 'https://github.com/example/tool'],
    ['root with different case and trailing slash', 'https://GitHub.com/Example/Tool/'],
    ['root with interface parameters', 'https://github.com/example/tool?tab=readme#intro'],
    ['HTTPS clone URL with trailing slash', 'https://github.com/Example/Tool.git/'],
    ['no URL', undefined],
    ['non-GitHub URL', 'https://example.org/citation'],
    ['non-root GitHub URL', 'https://github.com/example/other/releases/tag/v1'],
    ['GitHub topic URL', 'https://github.com/topics/input-output'],
    ['GitHub organization URL', 'https://github.com/orgs/example'],
  ]) {
    await t.test(label, async () => {
      const { next, failed } = await collectCitations(
        [repo], {}, async () => lookup(undefined, 'software', url), () => {},
      );
      assert.equal(failed, 0);
      assert.equal(next.tool.source, 'https://github.com/example/tool');
      assert.equal(next.tool.citation.URL, url);
    });
  }
});

test('checks the DOI rather than the repository URL when the project has both', async () => {
  const project = { ...software, links: { repo: 'https://github.com/example/tool' } };
  const { next, failed } = await collectCitations(
    [project], {}, async (source) => lookup(source, 'software', 'https://github.com/example/archive'), () => {},
  );
  assert.equal(failed, 0);
  assert.equal(next.tool.citation.DOI, '10.1234/tool');
});

test('uses the exact Zenodo release DOI for a concept or a pinned project DOI', async () => {
  const concept = '10.5281/zenodo.100';
  const release = '10.5281/zenodo.101';
  const calls = [];
  const { next, failed } = await collectCitations(
    [
      { ...software, id: 'tool', doi: concept },
      { ...software, id: 'pinned', doi: release },
    ],
    {},
    async (source) => {
      calls.push(source);
      return lookup(source);
    },
    () => {},
    async (url, { headers }) => {
      assert.equal(headers.accept, 'application/json');
      assert.match(headers['user-agent'], /CML-Project-Gallery/);
      assert.match(url, /^https:\/\/zenodo\.org\/api\/records\/10[01]$/);
      return Response.json({ doi: release, conceptdoi: concept });
    },
  );
  assert.equal(failed, 0);
  assert.deepEqual(calls, [release, release]);
  assert.equal(next.pinned.source, release);
  assert.equal(next.tool.source, concept);
  assert.equal(next.tool.citation.DOI, release);
  assert.deepEqual(projectCitation(next, 'tool', { ...software, doi: concept }), next.tool.citation);
});

test('keeps the previous exact citation if Zenodo or CiteSync identifies a different artifact', async () => {
  const concept = '10.5281/zenodo.100';
  const release = '10.5281/zenodo.101';
  const project = { ...software, doi: concept };
  const existing = { tool: { source: concept, citation: { DOI: release } } };
  for (const [metadata, candidate, lookupCalls] of [
    [{ doi: '10.5281/zenodo.300', conceptdoi: '10.5281/zenodo.200' }, release, 0],
    [{ doi: release, conceptdoi: concept }, concept, 1],
  ]) {
    let calls = 0;
    const { next, failed } = await collectCitations(
      [project], existing,
      async () => {
        calls++;
        return lookup(candidate);
      },
      () => {},
      async () => Response.json(metadata),
    );
    assert.equal(failed, 1);
    assert.equal(calls, lookupCalls);
    assert.deepEqual(next.tool, existing.tool);
  }
});

test('ignores projects with no supported source and reports temporary Zenodo failures', async () => {
  const cited = { ...software, doi: '10.5281/zenodo.100' };
  const existing = { tool: { source: cited.doi, citation: { title: 'Reviewed tool' } } };
  const messages = [];
  const { next, failed } = await collectCitations(
    [cited, { id: 'notes', links: { repo: 'https://example.net/repo' } }],
    existing,
    () => assert.fail('CiteSync should not look up an unresolved source'),
    (message) => messages.push(message),
    async () => new Response(null, { status: 503 }),
  );
  assert.equal(failed, 1);
  assert.deepEqual({ ...next }, existing);
  assert.deepEqual(messages, [
    'skip notes: no project DOI or GitHub repository',
    'skip tool: Zenodo lookup returned HTTP 503',
  ]);
});

test('rejects unusable CiteSync responses while retaining a reviewed citation', async (t) => {
  const existing = { tool: { source: '10.1234/tool', citation: { title: 'Reviewed tool' } } };
  for (const [label, candidate, explanation] of [
    ['wrong schema version', { ...lookup(software.doi), schema_version: 2 }, /unexpected CiteSync output/],
    ['wrong output format', { schema_version: 1, citation: { format: 'text' } }, /unexpected CiteSync output/],
    ['empty result', { schema_version: 1, citation: { format: 'csl-json', text: '[]' } }, /lacks an ID, title, type or author/],
    ['wrong citation type', lookup('10.1234/tool', 'dataset'), /source is not software/],
  ]) {
    await t.test(label, async () => {
      const messages = [];
      const { next, failed } = await collectCitations(
        [software], existing, async () => candidate, (message) => messages.push(message),
      );
      assert.equal(failed, 1);
      assert.deepEqual({ ...next }, existing);
      assert.match(messages[0], explanation);
    });
  }
});

test('does not cite a dataset as software even when its DOI matches', async () => {
  const messages = [];
  const { next, failed } = await collectCitations(
    [data], {}, async (source) => lookup(source, 'software'), (message) => messages.push(message),
  );
  assert.equal(failed, 1);
  assert.deepEqual(Object.keys(next), []);
  assert.deepEqual(messages, ['skip data: source is not a dataset']);
});

test('reports structured provider errors and handles missing or invalid error reports', async (t) => {
  for (const [stdout, explanation] of [
    ['{"errors":[{"message":"Source is temporarily unavailable"}]}', 'Source is temporarily unavailable'],
    ['{"errors":[]}', 'CiteSync command failed'],
    ['upstream error', 'CiteSync could not return a valid report'],
    [undefined, 'CiteSync command failed'],
    [null, 'CiteSync lookup failed'],
  ]) {
    await t.test(explanation, async () => {
      const messages = [];
      const { next, failed } = await collectCitations([software], {}, async () => {
        throw Object.assign(new Error(stdout === null ? '' : 'CiteSync command failed'), { stdout });
      }, (message) => messages.push(message));
      assert.equal(failed, 1);
      assert.deepEqual(Object.keys(next), []);
      assert.deepEqual(messages, [`skip tool: ${explanation}`]);
    });
  }
});

test('the citation command refreshes its snapshot and exits nonzero after a partial failure', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery-citations-cli-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const cli = fileURLToPath(new URL('./project-citations.mjs', import.meta.url));
  const snapshot = join(directory, 'citations.json');
  const oldData = { source: data.doi, citation: { title: 'Reviewed dataset' } };
  // Exercise the real entry point without reading or writing a checked-in snapshot or starting uvx.
  const setup = `
    import assert from 'node:assert/strict';
    import { writeFile } from 'node:fs/promises';
    import { mock } from 'node:test';
    import { promisify } from 'node:util';
    globalThis.fetch = () => assert.fail('Unexpected network request');
    const projects = ${JSON.stringify([software, data])};
    const oldData = ${JSON.stringify(oldData)};
    mock.module('node:fs/promises', {
      namedExports: {
        readFile: async (url, encoding) => {
          assert.equal(encoding, 'utf8');
          if (url.pathname.endsWith('/dist/projects.json')) return JSON.stringify(projects);
          assert.ok(url.pathname.endsWith('/src/data/project-citations.json'));
          return JSON.stringify({ data: oldData });
        },
        writeFile: async (url, text) => {
          assert.ok(url.pathname.endsWith('/src/data/project-citations.json'));
          assert.ok(text.endsWith('\\n'));
          return writeFile(${JSON.stringify(snapshot)}, text);
        },
      },
    });
    async function execFile(command, args, options) {
      const source = args.at(-1);
      assert.equal(command, 'uvx');
      assert.deepEqual(args.slice(0, -1), ['citesync@0.10.0', 'cite', '--format', 'csl-json', '--json']);
      assert.equal(options.timeout, 60_000);
      if (source === '10.1234/data') {
        throw Object.assign(new Error('Provider failed'), {
          stdout: '{"errors":[{"message":"Dataset temporarily unavailable"}]}',
        });
      }
      assert.equal(source, '10.1234/tool');
      return { stdout: ${JSON.stringify(JSON.stringify(lookup('10.1234/tool')))}, stderr: '' };
    }
    execFile[promisify.custom] = execFile;
    mock.module('node:child_process', { namedExports: { execFile } });
  `;
  await assert.rejects(
    () => run(process.execPath, [
      '--experimental-test-module-mocks', '--import', 'data:text/javascript,' + encodeURIComponent(setup), cli,
    ]),
    { code: 1, stdout: /skip data: Dataset temporarily unavailable[\s\S]*cite tool/ },
  );
  const actual = JSON.parse(await readFile(snapshot, 'utf8'));
  assert.deepEqual(actual.data, oldData);
  assert.equal(actual.tool.citation.DOI, '10.1234/tool');
  assert.equal(actual.tool.citation.abstract, undefined);
});
