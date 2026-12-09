import assert from 'node:assert/strict';
import test from 'node:test';
import { projectCitation } from '../src/lib/project-citations.ts';
import { collectCitations } from './project-citations.mjs';

const software = { id: 'tool', type: 'software', doi: '10.1234/Tool', links: {} };
const data = { id: 'data', type: 'data', doi: '10.1234/data', links: {} };
const lookup = (source, type = 'software') => ({
  schema_version: 1,
  citation: { format: 'csl-json', text: JSON.stringify([{
    id: 'cite-key', type, title: 'Reviewed title', author: [{ literal: 'Example team' }],
    DOI: source, abstract: 'Not for redistribution',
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
