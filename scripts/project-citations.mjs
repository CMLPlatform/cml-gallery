import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { citationSource } from '../src/lib/project-citations.ts';

const run = promisify(execFile);
const catalogue = new URL('../dist/projects.json', import.meta.url);
const output = new URL('../src/data/project-citations.json', import.meta.url);
const zenodoDoi = /^10\.5281\/zenodo\.(\d+)$/;
const githubRepository = /^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/?(?:[?#].*)?$/i;
// Keep bibliography fields only. Provider abstracts and internal lookup details do not belong in downloads.
const fields = ['id', 'type', 'title', 'author', 'issued', 'version', 'publisher', 'container-title', 'volume', 'issue', 'page', 'DOI', 'URL'];

// GitHub also serves topics, organization pages and other non-repository routes with two segments.
const githubSiteRoutes = new Set(['collections', 'marketplace', 'orgs', 'sponsors', 'topics', 'users']);

function repositoryIdentity(url) {
  const identity = typeof url === 'string'
    ? githubRepository.exec(url.trim())?.[1].toLowerCase().replace(/\.git$/, '')
    : undefined;
  return identity && !githubSiteRoutes.has(identity.split('/')[0]) ? identity : undefined;
}

async function lookup(source) {
  const args = ['cite', '--format', 'csl-json', '--json', source];
  const { stdout } = await run('uvx', ['citesync@0.10.0', ...args], { timeout: 60_000 });
  return JSON.parse(stdout);
}

async function resolveReleaseDoi(source, request) {
  const match = zenodoDoi.exec(source);
  if (!match) return source;
  const response = await request(`https://zenodo.org/api/records/${match[1]}`, {
    headers: {
      accept: 'application/json',
      'user-agent': 'CML-Project-Gallery (https://github.com/CMLPlatform/cml-gallery)',
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Zenodo lookup returned HTTP ${response.status}`);
  const { doi, conceptdoi } = await response.json();
  if (typeof doi !== 'string' || !zenodoDoi.test(doi) || (source !== doi && source !== conceptdoi)) {
    throw new Error('Zenodo returned an unrelated record');
  }
  return doi;
}

export async function collectCitations(projects, previous, cite = lookup, report = console.log, request = fetch) {
  const next = Object.create(null);
  let failed = 0;
  for (const project of projects.toSorted((a, b) => a.id.localeCompare(b.id))) {
    const source = citationSource(project);
    if (!source) {
      report(`skip ${project.id}: no project DOI or GitHub repository`);
      continue;
    }
    try {
      // A concept DOI follows the latest release. Keep it as the listing key only.
      const citeDoi = await resolveReleaseDoi(source, request);
      const result = await cite(citeDoi);
      if (result.schema_version !== 1 || result.citation?.format !== 'csl-json') {
        throw new Error('unexpected CiteSync output');
      }
      const [item] = JSON.parse(result.citation.text);
      if (!item?.id || !item.title || !item.type || !Array.isArray(item.author) || !item.author.length) {
        throw new Error('citation lacks an ID, title, type or author');
      }
      if (project.doi && item.DOI?.toLowerCase() !== citeDoi) throw new Error('citation DOI differs from the identified artifact');
      if (!project.doi) {
        const expected = repositoryIdentity(source);
        const repository = repositoryIdentity(item.URL);
        if (expected && repository && repository !== expected) {
          throw new Error('citation repository URL differs from the identified artifact');
        }
      }
      if (project.type === 'data' && item.type !== 'dataset') throw new Error('source is not a dataset');
      if (project.type === 'software' && item.type !== 'software') throw new Error('source is not software');
      next[project.id] = { source, citation: Object.fromEntries(fields.filter((key) => Object.hasOwn(item, key)).map((key) => [key, item[key]])) };
      report(`cite ${project.id}`);
    } catch (error) {
      failed++;
      // A lookup failure must not discard a previously reviewed citation for the same source.
      if (Object.hasOwn(previous, project.id) && previous[project.id].source === source) next[project.id] = previous[project.id];
      let message = error.message;
      if (error.stdout) {
        try {
          message = JSON.parse(error.stdout).errors?.[0]?.message ?? message;
        } catch {
          message = 'CiteSync could not return a valid report';
        }
      }
      report(`skip ${project.id}: ${message || 'CiteSync lookup failed'}`);
    }
  }
  return { next, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
  const { next, failed } = await collectCitations(await readJson(catalogue), await readJson(output));
  await writeFile(output, `${JSON.stringify(next, null, 2)}\n`);
  if (failed) process.exitCode = 1;
}
