import assert from 'node:assert/strict';
import { it } from 'node:test';
import { doiResolverUrl, sameDoi } from './doi.ts';

it('DOI resolver links keep reserved characters in the identifier', () => {
  const doi = '10.1234/a#b?c%2f';
  const url = new URL(doiResolverUrl(doi));
  assert.equal(decodeURIComponent(url.pathname.slice(1)), doi);
  assert.equal(url.search, '');
  assert.equal(url.hash, '');
  assert.equal(doiResolverUrl('10.5281/zenodo.42'), 'https://doi.org/10.5281/zenodo.42');
});

it('DOIs compare without regard to case', () => {
  assert.ok(sameDoi('10.9999/Example.ABC', '10.9999/example.abc'));
  assert.equal(sameDoi('10.9999/example.abc', '10.9999/example.abd'), false);
  assert.equal(sameDoi('10.9999/example.abc', undefined), false);
});

it('DOI resolver links survive a lone surrogate', () => {
  assert.equal(doiResolverUrl('10.1234/a\uD800b'), 'https://doi.org/10.1234/a%EF%BF%BDb');
});
