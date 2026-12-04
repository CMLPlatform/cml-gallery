import { readFile } from 'node:fs/promises';
import { projectSearchDetails } from '../src/lib/project-presentation.ts';
import { createSearch, searchText } from '../src/lib/search.ts';

const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const projects = await json(new URL('../dist/projects.json', import.meta.url));
const records = projects.map((project) => ({
  id: project.id,
  name: project.name,
  doi: project.doi,
  search: searchText(project),
  searchDetails: projectSearchDetails(project.id, project),
  searchAliases: project.searchAliases,
}));
const rank = createSearch(records);
const baseFields = records.map(({ searchDetails, ...record }) => record);
const rankBaseFields = createSearch(baseFields);

for (const name of [
  'search-queries.json',
  'search-queries-holdout.json',
  'search-queries-aliases.json',
  'search-queries-discovery.json',
]) {
  const cases = await json(new URL(name, import.meta.url));
  for (const [group, queries] of Object.entries(cases)) {
    const methods = {
      literal: (q) => records.filter(({ search }) => search.includes(q.trim().toLowerCase())),
      baseFields: rankBaseFields,
      ranked: rank,
    };
    for (const [method, search] of Object.entries(methods)) {
      let first = 0;
      let topThree = 0;
      let abstained = 0;
      const misses = [];
      for (const [query, expected] of queries) {
        if (expected.some((id) => !records.some((record) => record.id === id))) {
          throw new Error(`The judgments for "${query}" name an unpublished project`);
        }
        const ids = search(query).map(({ id }) => id);
        if (ids.length === 0) abstained++;
        if (expected.includes(ids[0])) first++;
        if (ids.slice(0, 3).some((id) => expected.includes(id))) topThree++;
        if (expected.length ? !expected.includes(ids[0]) : ids.length > 0) {
          misses.push({ query, expected, actual: ids.slice(0, 3) });
        }
      }
      console.log(JSON.stringify({ set: name, group, method, queries: queries.length, first, topThree, abstained, misses }));
    }
  }
}
