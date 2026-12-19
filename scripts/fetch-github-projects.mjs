#!/usr/bin/env node
/**
 * OPTIONAL automated ingestion (Step 3).
 *
 * Fetches public repositories in the CMLPlatform GitHub org that carry the
 * `cml-showcase` topic and writes a DRAFT gallery entry for each one, derived
 * from the repo's metadata (description, homepage, topics, licence, README
 * excerpt). When the repo has a CITATION.cff, or else a codemeta.json, its
 * authors and DOI fill the draft's `authors` and `doi`.
 *
 * Drafts are written with `draft: true`, so they're excluded from the built
 * site until a maintainer reviews one, fills the TODO fields (department,
 * and authors when no citation file named them), and removes the flag. Each
 * draft is checked against the same schema the site builds with before it is
 * written.
 *
 * A repo is skipped when an existing entry already links to it
 * (`links.repo`) or carries the same DOI, when a file of the same name
 * exists, or when it is listed in `scripts/ingest-skip.txt`.
 *
 *   node scripts/fetch-github-projects.mjs            # write new drafts
 *   node scripts/fetch-github-projects.mjs --dry-run  # show what it would write
 *
 * Set GITHUB_TOKEN in the environment for a higher API rate limit (optional).
 */

import { existsSync } from 'node:fs';
import { writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { z } from 'astro/zod';
import { parse as parseYaml } from 'yaml';
import { entrySchema, SUMMARY_MAX } from '../src/lib/entry.ts';
import { escapeMarkdown, existingIdentities, normalizeDoi, normalizeRepoUrl, readOptionalFile } from './ingest-entries.mjs';

const ORG = 'CMLPlatform';
const TOPIC = 'cml-showcase';
const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', 'src', 'content', 'projects');
const SKIP_FILE = join(HERE, 'ingest-skip.txt');
const EXCERPT_MAX = 600;
const PAGE_SIZE = 100;
const RESULT_LIMIT = 1000;

const repoMetadata = z.object({
  name: z.string().min(1),
  full_name: z.string().regex(/^[a-z0-9-]+\/[a-z0-9._-]+$/i),
  private: z.literal(false),
  visibility: z.literal('public').optional(),
  description: z.string().nullish(),
  topics: z.array(z.string()).nullish(),
  html_url: z.string().nullish(),
  homepage: z.string().nullish(),
  license: z.object({ spdx_id: z.string().nullish() }).nullish(),
});

// ── pure helpers ────────────────────────────────────────────────────────────

export function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function truncate(text, max) {
  const t = String(text).trim();
  return t.length <= max ? t : t.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + '…';
}

// An image or link with an inline `(url)` or a reference `[label]` target, optionally wrapped in a link.
// Alt text, labels and URLs exclude brackets, and URLs allow only one level of parentheses,
// so every match attempt stops at the next bracket and matching stays linear.
const TARGET = String.raw`(?:\((?:[^()[\]\s]|\([^()[\]\s]*\))*\)|\[[^[\]]*\])`;
const BADGE = new RegExp(String.raw`\[?!?\[[^[\]]*\]${TARGET}(?:\]${TARGET})?`, 'g');

/** Pull the first real paragraph out of a README, skipping title/badges/code. */
export function readmeExcerpt(md) {
  const lines = String(md).split('\n');
  const para = [];
  let fence = ''; // the open fence's marker; only the same marker closes it
  for (const raw of lines) {
    const line = raw.trim();
    const marker = line.slice(0, 3);
    if (marker === '```' || marker === '~~~') {
      if (!fence) fence = marker;
      else if (fence === marker) fence = '';
      continue;
    }
    if (fence) continue;
    if (!line) { if (para.length) break; else continue; }
    if (line.startsWith('#')) continue; // heading
    if (!line.replace(BADGE, '').trim()) continue; // line of images or (linked) badges
    if (/^\[[^[\]]+\]:\s/.test(line)) continue; // link reference definition
    if (/^[-=]{3,}$/.test(line)) continue; // setext underline / hr
    para.push(line);
  }
  return truncate(para.join(' ').replace(/\s+/g, ' '), EXCERPT_MAX);
}

/** Repo full names (owner/name) in the skip list: one per line, `#` comments. */
export function parseSkipList(text) {
  return new Set(
    String(text)
      .split('\n')
      .map((l) => l.replace(/#.*/, '').trim().toLowerCase())
      .filter(Boolean),
  );
}

/** The bare DOI (`10.…/…`) in a string such as `https://doi.org/10.5281/zenodo.1`, if any. */
export function bareDoi(text) {
  if (typeof text === 'string' && /^https?:\/\/(?:dx\.)?doi\.org\//i.test(text.trim())) {
    return normalizeDoi(text) ?? undefined;
  }
  return typeof text === 'string' ? /\b(10\.\d{4,9}\/[^\s"'<>]+)/.exec(text)?.[1] : undefined;
}

/** Authors and DOI from a CITATION.cff: `authors:` names and the top-level `doi:`, else the first DOI under `identifiers:`. */
export function parseCitationCff(text) {
  let cff;
  try {
    cff = parseYaml(text);
  } catch {
    return { authors: [] }; // a broken file leaves the TODO placeholder for a maintainer
  }
  const authors = [cff?.authors ?? []]
    .flat()
    .map((p) =>
      typeof p?.name === 'string' && p.name.trim() ? p.name
        : [p?.['given-names'], p?.['name-particle'], p?.['family-names'], p?.['name-suffix']]
          .filter((name) => typeof name === 'string' && name.trim()).join(' '),
    )
    .filter(Boolean);
  const doi = bareDoi(cff?.doi) ?? [cff?.identifiers ?? []].flat()
    .map((id) => id?.type === 'doi' ? bareDoi(id.value) : undefined)
    .find(Boolean);
  return { authors, doi };
}

/** Authors and DOI from CodeMeta; malformed values and contribution roles supply no author name. */
export function parseCodemeta(text) {
  let meta;
  try {
    meta = JSON.parse(text);
  } catch {
    return { authors: [] }; // a broken file leaves the TODO placeholder for a maintainer
  }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return { authors: [] };
  const nameText = (value) => typeof value === 'string' ? value.trim() : '';
  const authors = [meta.author ?? []]
    .flat()
    .filter((a) => ![a?.type, a?.['@type']].flat().some((type) =>
      ['Role', 'https://schema.org/Role', 'http://schema.org/Role'].includes(type)))
    .map((a) => typeof a === 'string' ? nameText(a) : nameText(a?.name)
      || [a?.givenName, a?.familyName].map(nameText).filter(Boolean).join(' '))
    .filter(Boolean);
  const doi = [meta.identifier, meta['@id']]
    .flat()
    .map((id) => bareDoi(typeof id === 'object' ? id?.value : id))
    .find(Boolean);
  return { authors, doi };
}

/** Serialise a value as a YAML scalar/array (double-quoted strings are safe). */
export function yamlValue(v) {
  if (Array.isArray(v)) {
    if (!v.length) return ' []';
    return '\n' + v.map((x) => `  - ${JSON.stringify(String(x))}`).join('\n');
  }
  if (typeof v === 'boolean') return String(v);
  return JSON.stringify(String(v));
}

/**
 * The draft entry's frontmatter fields, validated against the site's schema.
 * `meta` holds the authors and DOI read from the repo's citation file, if any.
 */
export function toEntryFields(repo, meta = {}) {
  const fields = {
    name: repo.name,
    summary: truncate(repo.description?.trim() || repo.name, SUMMARY_MAX),
    authors: meta.authors?.length ? meta.authors : ['TODO: add author(s)'],
    department: 'Industrial Ecology', // TODO: verify (schema needs a valid value)
    type: 'software', // TODO: verify (software | data | model | other)
    tags: (repo.topics || []).filter((t) => t !== TOPIC).slice(0, 8),
    links: {},
    draft: true,
  };
  // GitHub reports NOASSERTION for a licence file it cannot match to one SPDX id.
  const spdx = repo.license?.spdx_id;
  if (spdx && spdx !== 'NOASSERTION') fields.license = spdx;
  if (meta.doi) fields.doi = meta.doi;
  if (repo.html_url) fields.links.repo = repo.html_url;
  // GitHub lets owners type a homepage without a scheme; the schema needs a full URL.
  if (/^https?:\/\//i.test(repo.homepage || '')) fields.links.demo = repo.homepage;
  entrySchema.parse(fields);
  return fields;
}

export function toEntryFile(repo, excerpt, meta) {
  const fields = toEntryFields(repo, meta);
  const lines = [
    '---',
    '# ─────────────────────────────────────────────────────────────',
    `# AUTO-GENERATED DRAFT from ${repo.full_name}: review before publishing.`,
    '# Fill in or check `department` and `authors`, then remove `draft: true`.',
    '# ─────────────────────────────────────────────────────────────',
    `name: ${yamlValue(fields.name)}`,
    `summary: ${yamlValue(fields.summary)}`,
    `authors:${yamlValue(fields.authors)}`,
    `department: ${yamlValue(fields.department)}`,
    `type: ${yamlValue(fields.type)}`,
    `tags:${yamlValue(fields.tags)}`,
    ...['license', 'doi'].filter((k) => fields[k]).map((k) => `${k}: ${yamlValue(fields[k])}`),
    Object.keys(fields.links).length ? 'links:' : 'links: {}',
    ...Object.entries(fields.links).map(([k, v]) => `  ${k}: ${yamlValue(v)}`),
    'draft: true',
    '---',
    '',
    excerpt ? escapeMarkdown(excerpt) : '_No description available. Add one here._',
    '',
  ];
  return lines.join('\n');
}

// ── side-effecting bits ─────────────────────────────────────────────────────

async function gh(path, accept = 'application/vnd.github+json') {
  const headers = { Accept: accept, 'User-Agent': 'cml-gallery-ingest' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(30_000) }).catch((error) => {
    throw error?.name === 'TimeoutError' ? new Error(`GitHub request timed out after 30 s: ${path}`, { cause: error }) : error;
  });
  if (!res.ok) {
    const err = new Error(`GitHub ${res.status} for ${path}: ${await res.text()}`);
    err.status = res.status;
    throw err;
  }
  return accept.includes('raw') ? res.text() : res.json();
}

/** The awaited value, or null when GitHub answers 404 (absent). Any other error is rethrown. */
export async function absentOn404(promise) {
  try {
    return await promise;
  } catch (err) {
    if (err.status === 404) return null;
    throw err; // rate limit or outage: fail the run rather than write a draft missing data
  }
}

const github = {
  async fetchRepos() {
    const repos = [];
    const seen = new Set();
    const params = new URLSearchParams({ q: `org:${ORG} topic:${TOPIC} is:public`, per_page: PAGE_SIZE });
    let count;
    for (let page = 1; count === undefined || repos.length < count; page++) {
      params.set('page', page);
      const search = await gh(`/search/repositories?${params}`);
      if (search?.incomplete_results === true) throw new Error(`GitHub repository search returned incomplete results on page ${page}`);
      const pageCount = search?.total_count;
      if (!Array.isArray(search?.items) || search.incomplete_results !== false || !Number.isSafeInteger(pageCount) || pageCount < 0) {
        throw new Error(`GitHub returned an invalid repository search response on page ${page}`);
      }
      if (pageCount > RESULT_LIMIT) {
        throw new Error(`GitHub returned ${pageCount} repositories, above the ${RESULT_LIMIT}-result limit for search`);
      }
      count ??= pageCount;
      if (count !== pageCount) throw new Error(`GitHub repository search result count changed on page ${page}. Run the importer again.`);
      if (search.items.length !== Math.min(PAGE_SIZE, count - repos.length)) {
        throw new Error(`GitHub repository search returned incomplete results on page ${page}`);
      }
      for (const repo of search.items) {
        const name = typeof repo?.full_name === 'string' && repo.full_name.toLowerCase();
        if (!name) continue;
        if (seen.has(name)) throw new Error(`GitHub search repeated a repository on page ${page}. Run the importer again.`);
        seen.add(name);
      }
      repos.push(...search.items);
    }
    return repos;
  },
  async readme(fullName) {
    return (await absentOn404(gh(`/repos/${fullName}/readme`, 'application/vnd.github.raw+json'))) ?? '';
  },
  /** A file's text from the repo's default branch, or null when it does not exist. */
  repoFile(fullName, path) {
    return absentOn404(gh(`/repos/${fullName}/contents/${path}`, 'application/vnd.github.raw+json'));
  },
};

/** Authors and DOI from CITATION.cff, or from codemeta.json when there is no CITATION.cff. */
async function citationMeta(fullName, repoFile) {
  const cff = await repoFile(fullName, 'CITATION.cff');
  if (cff !== null) return parseCitationCff(cff);
  const codemeta = await repoFile(fullName, 'codemeta.json');
  return codemeta !== null ? parseCodemeta(codemeta) : {};
}

export async function main({
  outDir = OUT_DIR,
  skipFile = SKIP_FILE,
  dryRun = false,
  fetchRepos = github.fetchRepos,
  readme = github.readme,
  repoFile = github.repoFile,
  log = console.log,
} = {}) {
  const repos = await fetchRepos();
  log(`Found ${repos.length} repo(s) tagged "${TOPIC}" in ${ORG}.`);
  const { dois, repositories, slugs } = await existingIdentities(outDir);
  const skipList = parseSkipList(await readOptionalFile(skipFile));
  const planned = new Set();

  let written = 0, skipped = 0;
  for (const input of repos) {
    const parsed = repoMetadata.safeParse(input);
    if (!parsed.success) {
      log('  skip  repository with invalid metadata');
      skipped++;
      continue;
    }
    const repo = parsed.data;
    const slug = slugify(repo.name);
    const file = join(outDir, `${slug}.md`);
    const repository = normalizeRepoUrl(repo.html_url);
    const reason = skipList.has(repo.full_name.toLowerCase())
      ? 'listed in ingest-skip.txt'
      : repositories.has(repository)
        ? 'an entry already links to it'
        : !slug
          ? 'repository name has no usable filename'
          : slugs.has(slug) || planned.has(file) || existsSync(file) || existsSync(`${file}x`)
            ? 'this project slug or filename is already taken'
            : null;
    if (reason) {
      log(`  skip  ${repo.name} (${reason})`);
      skipped++;
      continue;
    }
    const meta = await citationMeta(repo.full_name, repoFile);
    const doi = normalizeDoi(meta.doi);
    if (skipList.has(doi) || dois.has(doi)) {
      const reason = skipList.has(doi) ? 'DOI listed in ingest-skip.txt' : 'an entry already has this DOI';
      log(`  skip  ${repo.name} (${reason})`);
      skipped++;
      continue;
    }
    const excerpt = readmeExcerpt(await readme(repo.full_name));
    let contents;
    try {
      contents = toEntryFile(repo, excerpt, meta);
    } catch (err) {
      if (!err?.issues) throw err; // only a schema failure is this repo's problem
      // One repo with odd metadata must not cost the PR for the others.
      log(`  skip  ${repo.name} (draft fails the schema: ${err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')})`);
      skipped++;
      continue;
    }
    if (dryRun) {
      log(`\n─── would write ${file} ───\n${contents}`);
    } else {
      await mkdir(outDir, { recursive: true });
      await writeFile(file, contents, { flag: 'wx' });
      log(`  draft ${repo.name} → ${file}`);
    }
    planned.add(file);
    if (repository) repositories.add(repository);
    if (doi) dois.add(doi);
    written++;
  }
  log(`\n${dryRun ? '[dry-run] ' : ''}${written} draft(s) ${dryRun ? 'to write' : 'written'}, ${skipped} skipped.`);
  return { written, skipped };
}

// Only act when run directly (`node …` / pnpm run ingest), not when imported.
const runDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (runDirectly) {
  main({ dryRun: process.argv.includes('--dry-run') }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
