import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { slug as githubSlug } from 'github-slugger';
import { parse as parseYaml } from 'yaml';

export function normalizeDoi(value) {
  if (typeof value !== 'string') return null;
  let doi = value.trim();
  const resolver = /^https?:\/\/(?:dx\.)?doi\.org\/([^?#]*)/i.exec(doi);
  if (resolver) {
    try {
      doi = decodeURIComponent(resolver[1]);
    } catch {
      return null;
    }
  }
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi.toLowerCase() : null;
}

export function normalizeRepoUrl(value) {
  if (typeof value !== 'string') return null;
  return value.trim().toLowerCase().replace(/\/+$/, '').replace(/\.git$/, '') || null;
}

/**
 * Upstream text as inert Markdown in a draft body: no raw HTML, autolinks or links,
 * which Astro would render live and the schema (front matter only) never checks.
 */
export function escapeMarkdown(text) {
  return String(text).replace(/[\\<[]/g, '\\$&');
}

export function entryIdentity(text) {
  const block = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)?.[1];
  const frontmatter = block === undefined ? undefined : parseYaml(block);
  return {
    doi: normalizeDoi(frontmatter?.doi),
    repo: normalizeRepoUrl(frontmatter?.links?.repo),
    slug: frontmatter?.slug ? String(frontmatter.slug) : undefined,
  };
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
  const slugs = new Set();
  for (const file of files) {
    if (!file.isFile() || !/\.mdx?$/.test(file.name)) continue;
    const path = join(file.parentPath, file.name);
    const text = await readFile(path, 'utf8');
    let identity;
    try {
      identity = entryIdentity(text);
    } catch (error) {
      // The duplicate check needs every identity, so a broken entry stops the run.
      throw new Error(`Cannot read the front matter of ${path}: ${error.message}`, { cause: error });
    }
    const { doi, repo, slug } = identity;
    const segments = relative(outDir, path).replace(/\.mdx?$/, '').split(sep);
    if (!file.name.startsWith('_') && !segments.some((segment) => segment.startsWith('.'))) {
      // Match the default Astro glob loader's ID for entries without an explicit slug.
      const id = slug ?? segments.map((segment) => githubSlug(segment)).join('/').replace(/\/index$/, '');
      slugs.add(id);
    }
    if (doi) dois.add(doi);
    if (repo) repositories.add(repo);
  }
  return { dois, repositories, slugs };
}
