import assert from 'node:assert/strict';
import { test as it } from 'node:test';
import { type Filters, filterQuery, matchesFacets, readFilters } from './filter.ts';

const card = {
  department: 'Industrial Ecology',
  type: 'software',
  tags: ['open-data', 'circular-economy'],
  hasExample: true,
};
const none: Filters = { q: '', dept: '', type: '', tags: [], examples: false };

it('matchesFacets applies every set filter, and any one tag', () => {
  assert.ok(matchesFacets(card, none));
  assert.ok(matchesFacets(card, { ...none, dept: 'Industrial Ecology', type: 'software' }));
  assert.equal(matchesFacets(card, { ...none, dept: 'Environmental Biology' }), false);
  assert.equal(matchesFacets(card, { ...none, type: 'data' }), false);
  assert.ok(matchesFacets(card, { ...none, tags: ['biodiversity', 'open-data'] }));
  assert.equal(matchesFacets(card, { ...none, tags: ['biodiversity'] }), false);
  assert.ok(matchesFacets(card, { ...none, examples: true }));
  assert.equal(matchesFacets({ ...card, hasExample: false }, { ...none, examples: true }), false);
  assert.equal(matchesFacets(card, { ...none, type: 'data', examples: true }), false);
});

it('filters round-trip through the query string', () => {
  const filters = { q: 'flow', dept: 'Industrial Ecology', type: 'data', tags: ['a', 'open-data'], examples: true };
  const query = filterQuery(filters);
  // biome-ignore lint/security/noSecrets: a query string, not a secret
  assert.equal(query, '?q=flow&dept=Industrial+Ecology&type=data&tags=a,open-data&examples=1');
  assert.deepEqual(readFilters(query), filters);
  assert.equal(filterQuery({ ...none, q: '  flow  ' }), '?q=flow');
  assert.equal(filterQuery({ ...none, q: '   ' }), '');
  assert.equal(filterQuery(none), '');
  assert.deepEqual(readFilters(''), none);
  // biome-ignore lint/security/noSecrets: a query string, not a secret
  assert.deepEqual(readFilters('?q=a%2Cb&tags=x%2Cy'), { ...none, q: 'a,b', tags: ['x', 'y'] });
});

it('filterQuery keeps parameters that are not filters', () => {
  // biome-ignore lint/security/noSecrets: a query string, not a secret
  const keep = '?utm_source=x&type=model&tags=a&examples=1';
  // biome-ignore lint/security/noSecrets: a query string, not a secret
  const want = '?utm_source=x&type=data';
  assert.equal(filterQuery({ ...none, type: 'data' }, keep), want);
});

it('only the canonical worked examples parameter activates the facet', () => {
  assert.equal(readFilters('?examples=1').examples, true);
  for (const invalid of ['', '0', 'true', 'yes']) assert.equal(readFilters(`?examples=${invalid}`).examples, false);
});
