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
