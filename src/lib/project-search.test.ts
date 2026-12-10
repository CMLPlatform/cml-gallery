import assert from 'node:assert/strict';
import { it } from 'node:test';
import citations from '../data/project-citations.json' with { type: 'json' };
import { projectSearchRecord } from './project-search.ts';
import { createSearch, searchWords } from './search.ts';

const listing = {
  name: 'Trade flow explorer',
  summary: 'Explore how trade changes the source of emissions.',
  authors: ['Example team'],
  type: 'software',
  tags: ['eeio', 'life-cycle-assessment'],
  links: {},
  searchAliases: ['Trade example'],
} as const;

it('a project indexes its displayed topics once and keeps exact search aliases', () => {
  const record = projectSearchRecord('example', listing);
  const text = searchWords(record.search);
  assert.ok(text.endsWith('environmentally extended input output eeio life cycle assessment'));
  assert.equal(text.split('life cycle assessment').length, 2);
  const rank = createSearch([record]);
  for (const query of ['environmentally extended input–output', 'EEIO', 'Trade example']) {
    assert.deepEqual(rank(query), [record], query);
  }
});

it('the search document includes reviewed evidence and the release DOI for this listing only', () => {
  const doi = citations.r9lab.source;
  const record = projectSearchRecord('r9lab', { ...listing, doi });
  assert.ok(record.searchDetails?.startsWith('Software '));
  assert.ok(record.searchDetails?.includes('Copper heatsink'));
  assert.equal(record.citationDoi, citations.r9lab.citation.DOI);
  assert.notEqual(record.citationDoi, doi);
  assert.equal(projectSearchRecord('r9lab', { ...listing, doi: '10.9999/different' }).citationDoi, undefined);
});

it('the search document passes through listed paper and repository identifiers', () => {
  const record = projectSearchRecord('example', {
    ...listing,
    links: {
      paper: 'https://doi.org/10.9999/paper',
      repo: 'https://github.com/example-team/trade-explorer',
    },
  });
  const rank = createSearch([record]);
  assert.deepEqual(rank('10.9999/paper'), [record]);
  assert.deepEqual(rank('https://github.com/example-team/trade-explorer'), [record]);
});
