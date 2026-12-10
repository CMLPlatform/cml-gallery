import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parse as parseYaml } from 'yaml';

export function normalizeDoi(value) {
  if (typeof value !== 'string') return null;
  const doi = value.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '');
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi.toLowerCase() : null;
}

export function normalizeRepoUrl(value) {
  if (typeof value !== 'string') return null;
  return value.trim().toLowerCase().replace(/\/+$/, '').replace(/\.git$/, '') || null;
}

export function entryIdentity(text) {
  const block = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)?.[1];
  const frontmatter = block === undefined ? undefined : parseYaml(block);
  return { doi: normalizeDoi(frontmatter?.doi), repo: normalizeRepoUrl(frontmatter?.links?.repo) };
}

function whenMissing(promise, fallback) {
  return promise.catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return fallback;
  });
}

export function readOptionalFile(path) {
  return whenMissing(readFile(path, 'utf8'), '');
}

/** Identities already claimed by published, draft or template entries. */
export async function existingIdentities(outDir) {
  // Entries can live in subdirectories, just like the content glob.
  const files = await whenMissing(readdir(outDir, { recursive: true, withFileTypes: true }), []);
  const dois = new Set();
  const repositories = new Set();
  for (const file of files) {
    if (!file.isFile() || !/\.mdx?$/.test(file.name)) continue;
    const { doi, repo } = entryIdentity(await readFile(join(file.parentPath, file.name), 'utf8'));
    if (doi) dois.add(doi);
    if (repo) repositories.add(repo);
  }
  return { dois, repositories };
}
