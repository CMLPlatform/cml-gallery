import assert from 'node:assert/strict';
import { it } from 'node:test';
import { citationSource } from './project-citations.ts';

it('a citation source is the project DOI or a GitHub repository root', () => {
  assert.equal(citationSource({ doi: '10.9999/Example', links: {} }), '10.9999/example');
  const repo = 'https://github.com/example-team/example-tool';
  assert.equal(citationSource({ links: { repo: `${repo}/` } }), repo);
  for (const url of [`${repo}/tree/main`, `${repo}/issues/1`, 'https://example.org/repo']) {
    assert.equal(citationSource({ links: { repo: url } }), undefined, url);
  }
});
