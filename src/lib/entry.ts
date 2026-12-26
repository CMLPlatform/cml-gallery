import { z } from 'astro/zod';

/**
 * The "ingestion contract" for the CML project gallery: the shape of one
 * project entry's frontmatter.
 *
 * It lives here, free of `astro:` imports, so the site
 * (`src/content.config.ts`) and both ingest scripts
 * (`scripts/fetch-github-projects.mjs`, `scripts/fetch-openalex-records.mjs`)
 * validate against the same schema.
 */

export const DEPARTMENTS = ['Industrial Ecology', 'Environmental Biology'] as const;
export const PROJECT_TYPES = ['software', 'data', 'model', 'other'] as const;
export const SUMMARY_MAX = 160;
// Entry files in src/content/projects: top level only, since an id with a slash has no page route,
// and not `_TEMPLATE.md` or a dotfile such as a macOS `._x.md` resource fork.
export const ENTRY_FILES = '[^_.]*.{md,mdx}';

export type Department = (typeof DEPARTMENTS)[number];
export type ProjectType = (typeof PROJECT_TYPES)[number];

// Links render as clickable hrefs, so only web URLs: `javascript:` and `data:` would pass z.url().
// The regex runs first because z.url() trims and ignores case, which `pattern` in /schema.json cannot.
const webUrl = z
  .string()
  .regex(/^https?:\/\//, 'Start the URL with `https://` or `http://`.')
  .pipe(z.url({ protocol: /^https?$/ }))
  .meta({ format: 'uri', pattern: '^https?://' });
const nonblankText = z.string().min(1).regex(/\S/, 'Use text with at least one non-whitespace character.');

// The ingest scripts fill unknown fields with "TODO …"; a published entry must not keep one.
const TODO = /^\s*TODO\b/i;

// Cards join tags with `|` and filter links with `,`, so a tag is lower-case letters, digits and dashes.
const TAG = /^[a-z0-9-]+$/;

// An SPDX licence id such as `MIT` or `CC-BY-4.0`, and a bare DOI such as `10.5281/zenodo.1234567`.
const SPDX_ID = /^[A-Za-z0-9.+-]+$/;
const DOI = /^10\.\d{4,9}\/\S+$/;

// An image under /public, such as `/images/x.png`. A remote image would leak readers' IP
// addresses and can change after review; `//host`, `/\host` and `..` would leave the base path.
const PUBLIC_PATH = /^(?!.*\/\.\.(?:\/|$))\/(?!\/)[\w./-]*$/;
const PUBLIC_PATH_HINT = 'Use a path under /public, e.g. `/images/my-project.png`.';

/** The `src` of a <Figure>, checked at build time against the same rule as `links.image`. */
export function publicPath(src: string): string {
  if (!PUBLIC_PATH.test(src)) throw new Error(`${PUBLIC_PATH_HINT} Got: ${src}`);
  return src;
}

export const entrySchema = z
  .object({
    // What it is
    name: nonblankText,
    summary: nonblankText.max(SUMMARY_MAX, `Keep the summary to one line (≤${SUMMARY_MAX} chars).`),
    // `description` is the Markdown body of the file, not a frontmatter field.

    // Alternative names or short phrases for an exact catalogue search.
    searchAliases: z.array(z.string().trim().min(1).meta({ pattern: '\\S' })).optional(),

    // Who & where
    authors: z.array(nonblankText).min(1, 'List at least one author.'),
    department: z.enum(DEPARTMENTS),

    // Classification (drives the filters)
    type: z.enum(PROJECT_TYPES),
    tags: z.array(z.string().regex(TAG, 'Write tags in lower case with dashes, e.g. `open-data`.')).default([]),

    // Licence and identifier, both optional. `doi` is the project's own DOI, without
    // https://doi.org/: for software or data on Zenodo, the concept DOI that covers
    // every version. A paper written about the project goes in `links.paper`.
    license: z.string().regex(SPDX_ID, 'Use an SPDX licence id, e.g. `MIT` or `CC-BY-4.0`.').optional(),
    doi: z.string().regex(DOI, 'Write the DOI bare, e.g. `10.5281/zenodo.1234567`.').optional(),

    // Links: all optional. Paste full URLs; for a paper about the project, paste
    // its DOI URL (https://doi.org/…). `image` is a path under /public, never a remote URL.
    links: z
      .object({
        repo: webUrl.optional(),
        demo: webUrl.optional(),
        docs: webUrl.optional(),
        paper: webUrl.optional(),
        image: z.string().regex(PUBLIC_PATH, PUBLIC_PATH_HINT).optional(),
      })
      .default({}),

    related: z
      .array(z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'Use the related project’s filename without its extension.'))
      .optional(),
    resources: z.array(z.object({ label: z.string().trim().min(1), url: webUrl })).optional(),

    // Curation
    featured: z.boolean().default(false),
    status: z.literal('proposal').optional(),

    // Set true for machine-generated or work-in-progress entries. Draft entries
    // are excluded from the built site; the ingest scripts write their drafts
    // with this flag.
    draft: z.boolean().default(false),
  })
  .superRefine((entry, ctx) => {
    if (entry.draft) return;
    for (const [field, values] of Object.entries({
      name: [entry.name],
      summary: [entry.summary],
      authors: entry.authors,
      tags: entry.tags,
    })) {
      if (values.some((v) => TODO.test(v))) {
        ctx.addIssue({
          code: 'custom',
          path: [field],
          message: `Replace the TODO placeholder in \`${field}\`, or add \`draft: true\` to keep the entry off the site.`,
        });
      }
    }
  });

type ProjectEntry = { id: string; data: z.output<typeof entrySchema> };

/** Keep public entries and remove related links that cannot lead to another public entry. */
export function publishEntries<T extends ProjectEntry>(entries: T[]): T[] {
  const published = entries.filter(({ data }) => !data.draft);
  const ids = new Set(published.map(({ id }) => id));
  return published.map((entry) => {
    if (!entry.data.related) return entry;
    const related = [...new Set(entry.data.related)].filter((id) => id !== entry.id && ids.has(id));
    const { related: _related, ...data } = entry.data;
    return { ...entry, data: related.length > 0 ? { ...data, related } : data };
  });
}

/** Catalogue order: featured entries first, then by name. */
export function byFeaturedThenName(a: ProjectEntry, b: ProjectEntry): number {
  if (a.data.featured !== b.data.featured) return a.data.featured ? -1 : 1;
  return a.data.name.localeCompare(b.data.name);
}
