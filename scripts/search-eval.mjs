import { readFile } from 'node:fs/promises';
import { projectSearchRecord } from '../src/lib/project-search.ts';
import { createSearch } from '../src/lib/search.ts';

const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const projects = await json(new URL('../dist/projects.json', import.meta.url));
const records = projects.map((project) => ({ id: project.id, ...projectSearchRecord(project.id, project) }));
const rank = createSearch(records);
const check = process.argv.includes('--check');
const knownIds = new Set(records.map(({ id }) => id));
const methods = check ? { ranked: rank } : {
  literal: (q) => records.filter(({ search }) => search.includes(q.trim().toLowerCase())),
  baseFields: createSearch(records.map(({ searchDetails, ...record }) => record)),
  ranked: rank,
};

const files = [
  'search-queries.json',
  'search-queries-holdout.json',
  'search-queries-aliases.json',
  'search-queries-discovery.json',
];
const sets = await Promise.all(files.map(async (name) => [name, await json(new URL(name, import.meta.url))]));
const releases = records.filter(({ doi, citationDoi }) => citationDoi && citationDoi !== doi);
sets.push(['checked-in citations', { 'release DOI': releases.map(({ id, citationDoi }) => [citationDoi, [id]]) }]);

for (const [name, cases] of sets) {
  for (const [group, queries] of Object.entries(cases)) {
    for (const [query, expected] of queries) {
      if (expected.some((id) => !knownIds.has(id))) {
        throw new Error(`The judgments for "${query}" name an unpublished project`);
      }
    }
    for (const [method, search] of Object.entries(methods)) {
      let first = 0;
      let topThree = 0;
      let abstained = 0;
      const misses = [];
      for (const [query, expected] of queries) {
        const ids = search(query).map(({ id }) => id);
        if (ids.length === 0) abstained++;
        if (expected.includes(ids[0])) first++;
        if (ids.slice(0, 3).some((id) => expected.includes(id))) topThree++;
        if (expected.length ? !expected.includes(ids[0]) : ids.length > 0) {
          misses.push({ query, expected, actual: ids.slice(0, 3) });
        }
      }
      if (check && misses.length) process.exitCode = 1;
      console.log(JSON.stringify({ set: name, group, method, queries: queries.length, first, topThree, abstained, misses }));
    }
  }
}
