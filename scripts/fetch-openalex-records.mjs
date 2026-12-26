#!/usr/bin/env node
/**
 * OPTIONAL automated ingestion, the second source next to fetch-github-projects.mjs.
 *
 * Asks OpenAlex for the datasets and software that Leiden University authors
 * with a CML ("Institute of Environmental Sciences") affiliation deposited on
 * Zenodo, and writes a DRAFT gallery entry for each one: title, authors, DOI,
 * type and the record's description. Drafts carry `draft: true`, so nothing is
 * published until a maintainer checks `department`, writes a summary that says
 * what the project is, and removes the flag. Existing files are never overwritten.
 *
 *   node scripts/fetch-openalex-records.mjs            # write new drafts
 *   node scripts/fetch-openalex-records.mjs --dry-run  # show what it would write
 */

import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'astro/zod';
import { entrySchema } from '../src/lib/entry.ts';
import { parseSkipList, slugify, truncate, yamlValue } from './fetch-github-projects.mjs';
import { escapeMarkdown, existingIdentities, normalizeDoi, normalizeRepoUrl, readOptionalFile } from './ingest-entries.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(HERE, '..', 'src', 'content', 'projects');
const SKIP_FILE = join(HERE, 'ingest-skip.txt');
const LEIDEN = 'I121797337'; // OpenAlex has no separate institution for CML
const BODY_MAX = 600;
const PAGE_SIZE = 100;
const OPENALEX_WORK_ID = /^https:\/\/openalex\.org\/W\d+$/;
const RESULT_LIMIT = 10_000;
// shortcut: a raw-affiliation text match, so a record whose authors give only "Leiden University" is missed.
const FILTER = [
  `institutions.id:${LEIDEN}`,
  'raw_affiliation_strings.search:"Institute of Environmental Sciences"',
  'type:dataset|software',
  'doi_starts_with:10.5281/zenodo', // Zenodo only: other hosts add supplement fragments and taxon records
].join(',');
const TYPES = { dataset: 'data', software: 'software' };

const workMetadata = z.object({
  title: z.string().trim().min(1),
  doi: z.string().transform(normalizeDoi).pipe(z.string()),
  type: z.enum(['dataset', 'software']),
  authorships: z.array(z.object({
    author: z.object({ display_name: z.string().trim().nullish() }).nullish(),
  }).nullish()).nullish(),
});
const abstractPositions = z.record(z.string(), z.array(z.number().int().nonnegative())).nullish();

/** Rebuild plain text from OpenAlex's abstract positions without allocating sparse arrays. */
export function abstractText(index) {
  const words = new Map();
  for (const [word, positions] of Object.entries(abstractPositions.parse(index) ?? {})) {
    for (const position of positions) words.set(position, word);
  }
  return [...words].sort(([a], [b]) => a - b).map(([, word]) => word).join(' ').replace(/\s+/g, ' ').trim();
}

/**
 * The `owner/repo` of a Zenodo GitHub release, which Zenodo titles `owner/repo: vX`, else undefined.
 * Only software records with a version after the colon count, so a dataset titled `A/B: …` is not one.
 */
export function releaseRepo(work) {
  return work?.type === 'software' ? /^([\w.-]+\/[\w.-]+): v?\d/i.exec(work.title?.trim() ?? '')?.[1] : undefined;
}

/** The draft entry's frontmatter fields, validated against the site's schema. */
export function toEntryFields(input) {
  const work = workMetadata.parse(input);
  const fields = {
    name: work.title,
    summary: 'TODO: one line on what it is',
    authors: (work.authorships ?? []).map((a) => a?.author?.display_name).filter(Boolean),
    department: 'Industrial Ecology', // TODO: verify (schema needs a valid value)
    type: TYPES[work.type],
    tags: [],
    doi: work.doi,
    links: {},
    draft: true,
  };
  const release = releaseRepo(work);
  if (release) fields.links.repo = `https://github.com/${release}`;
  if (!fields.authors.length) fields.authors = ['TODO: add author(s)'];
  entrySchema.parse(fields);
  return fields;
}

export function toEntryFile(work) {
  const f = toEntryFields(work);
  const body = truncate(abstractText(work.abstract_inverted_index), BODY_MAX);
  const id = typeof work.id === 'string' && OPENALEX_WORK_ID.test(work.id) ? ` ${work.id}` : '';
  return [
    '---',
    '# ─────────────────────────────────────────────────────────────',
    `# AUTO-GENERATED DRAFT from OpenAlex${id}: review before publishing.`,
    '# Check `department`, `authors` and `type`, write the summary, then remove `draft: true`.',
    '# ─────────────────────────────────────────────────────────────',
    `name: ${yamlValue(f.name)}`,
    `summary: ${yamlValue(f.summary)}`,
    `authors:${yamlValue(f.authors)}`,
    `department: ${yamlValue(f.department)}`,
    `type: ${yamlValue(f.type)}`,
    'tags: []',
    `doi: ${yamlValue(f.doi)}`,
    ...(f.links.repo ? ['links:', `  repo: ${yamlValue(f.links.repo)}`] : []),
    'draft: true',
    '---',
    '',
    body ? escapeMarkdown(body) : '_No description available. Add one here._',
    '',
  ].join('\n');
}

async function fetchWorks() {
  const works = [];
  const seen = new Set();
  // A cursor requires an API key after page one. Basic paging is enough for this filter.
  const url = new URL('https://api.openalex.org/works');
  url.search = new URLSearchParams({ filter: FILTER, per_page: PAGE_SIZE, sort: 'publication_date:desc' });
  let count;
  for (let page = 1; count === undefined || works.length < count; page++) {
    url.searchParams.set('page', page);
    const res = await fetch(url, {
      headers: { 'User-Agent': 'cml-gallery-ingest (https://github.com/CMLPlatform/cml-gallery)' },
      signal: AbortSignal.timeout(30_000),
    }).catch((error) => {
      throw error?.name === 'TimeoutError' ? new Error(`OpenAlex request timed out after 30 s: ${url}`, { cause: error }) : error;
    });
    if (!res.ok) throw new Error(`OpenAlex ${res.status} on page ${page}: ${await res.text()}`);
    const body = await res.json();
    const pageCount = body?.meta?.count;
    if (!Array.isArray(body?.results) || !Number.isSafeInteger(pageCount) || pageCount < 0) {
      throw new Error(`OpenAlex returned an invalid response on page ${page}`);
    }
    if (pageCount > RESULT_LIMIT) {
      throw new Error(`OpenAlex returned ${pageCount} results, above the ${RESULT_LIMIT}-result limit for basic paging`);
    }
    count ??= pageCount;
    if (count !== pageCount) throw new Error(`OpenAlex result count changed on page ${page}. Run the importer again.`);
    if (body.results.length !== Math.min(PAGE_SIZE, count - works.length)) {
      throw new Error(`OpenAlex returned incomplete results on page ${page}`);
    }
    for (const work of body.results) {
      const id = work?.id;
      if (typeof id !== 'string' || !OPENALEX_WORK_ID.test(id)) continue;
      if (seen.has(id)) throw new Error(`OpenAlex repeated a work on page ${page}. Run the importer again.`);
      seen.add(id);
    }
    works.push(...body.results);
  }
  return works;
}

export async function main({ outDir = OUT_DIR, skipFile = SKIP_FILE, dryRun = false, works = fetchWorks, log = console.log } = {}) {
  const found = (await works()).filter((work) =>
    work?.title && work?.doi && typeof work.type === 'string' && Object.hasOwn(TYPES, work.type),
  );
  log(`Found ${found.length} CML dataset or software record(s) on OpenAlex.`);
  const { dois, repositories, slugs } = await existingIdentities(outDir);
  const skipList = parseSkipList(await readOptionalFile(skipFile));
  const planned = new Set(); // Zenodo versions share a title, so plan the first valid draft only

  let written = 0, skipped = 0;
  for (const work of found) {
    const doi = normalizeDoi(work.doi);
    const title = typeof work.title === 'string' ? work.title.trim().normalize('NFC') : '';
    if (!doi || !title) {
      log('  skip  record without a valid DOI or title');
      skipped++;
      continue;
    }
    // One slug and repo per release series.
    const release = releaseRepo(work);
    // Zenodo versions have different DOIs. Keep the fallback path tied to the title.
    const slug = slugify(release ?? title) || `openalex-${createHash('sha256').update(title.toLowerCase()).digest('hex').slice(0, 16)}`;
    const file = join(outDir, `${slug}.md`);
    const reason = skipList.has(doi) || skipList.has(release?.toLowerCase())
      ? 'listed in ingest-skip.txt'
      : dois.has(doi)
        ? 'an entry already has this DOI'
        : release && repositories.has(normalizeRepoUrl(`https://github.com/${release}`))
          ? 'an entry already links to its repository'
          : release && planned.has(file)
            ? `a newer release of ${release} is drafted in this run` // OpenAlex lists newest first
            : slugs.has(slug) || planned.has(file) || existsSync(file) || existsSync(`${file}x`)
              ? 'this project slug or filename is already taken'
              : null;
    if (reason) {
      log(`  skip  ${doi} (${reason})`);
      skipped++;
      continue;
    }
    let contents;
    try {
      contents = toEntryFile(work);
    } catch (err) {
      if (!err?.issues) throw err;
      log(`  skip  ${doi} (draft fails the schema: ${err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')})`);
      skipped++;
      continue;
    }
    if (dryRun) {
      log(`\n─── would write ${file} ───\n${contents}`);
    } else {
      await mkdir(outDir, { recursive: true });
      await writeFile(file, contents, { flag: 'wx' });
      log(`  draft ${doi} → ${file}`);
    }
    planned.add(file);
    dois.add(doi);
    written++;
  }
  log(`\n${dryRun ? '[dry-run] ' : ''}${written} draft(s) ${dryRun ? 'to write' : 'written'}, ${skipped} skipped.`);
  return { written, skipped };
}

const runDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (runDirectly) {
  main({ dryRun: process.argv.includes('--dry-run') }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
