import assert from 'node:assert/strict';
import test from 'node:test';
import { projectCitation } from '../src/lib/project-citations.ts';
import { collectCitations } from './project-citations.mjs';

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
