import assert from 'node:assert/strict';
import { it } from 'node:test';
import { doiResolverUrl } from './doi.ts';

it('DOI resolver links keep reserved characters in the identifier', () => {
  const doi = '10.1234/a#b?c%2f';
  const url = new URL(doiResolverUrl(doi));
  assert.equal(decodeURIComponent(url.pathname.slice(1)), doi);
  assert.equal(url.search, '');
  assert.equal(url.hash, '');
  assert.equal(doiResolverUrl('10.5281/zenodo.42'), 'https://doi.org/10.5281/zenodo.42');
});
