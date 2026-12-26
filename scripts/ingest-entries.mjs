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

/** A repository URL as an identity key: lower case, `https://github.com/` for any GitHub host form, no trailing `/` or `.git`. */
export function normalizeRepoUrl(value) {
  if (typeof value !== 'string') return null;
  return (
    value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\/(?:www\.)?github\.com\//, 'https://github.com/')
      .replace(/\/+$/, '')
      .replace(/\.git$/, '') || null
  );
}

const MARKDOWN_ENTITIES = { '\\': '&#92;', '<': '&lt;', '[': '&#91;' };

/**
 * Upstream text as inert Markdown in a draft body. Every `<` and `[` becomes an HTML entity, so the
 * text opens no raw HTML (rendered unsanitised), `<…>` autolink, link or image, which the schema
 * (front matter only) never checks. Entities, not backslashes: a GFM bare-URL autolink swallows
 * the backslash and lets the next `<` start live HTML. `\` is encoded too so it cannot escape the
 * `&` of an entity, and `&` is left alone because an entity in the input decodes to text, never markup.
 * Not covered: bare `https://…` and `www.…` URLs stay autolinks by design, and emphasis still renders.
 */
export function escapeMarkdown(text) {
  return String(text).replace(/[\\<[]/g, (c) => MARKDOWN_ENTITIES[c]);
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
