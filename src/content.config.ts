import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { ENTRY_FILES, entrySchema } from './lib/entry.ts';

/**
 * Every project is one Markdown file in `src/content/projects/`, validated at
 * build time against the schema in `src/lib/entry.ts`: if a field is missing
 * or malformed, the build fails with a clear message, so a bad PR can't
 * silently ship a broken card.
 *
 * Files whose name starts with `_` (e.g. `_TEMPLATE.md`) or `.` and files in
 * subfolders are ignored by the glob loader below, so the template is never
 * rendered as a real project.
 */

const projects = defineCollection({
  loader: glob({ pattern: ENTRY_FILES, base: './src/content/projects' }),
  schema: entrySchema,
});

const trails = defineCollection({
  loader: glob({ pattern: '*.mdx', base: './src/content/trails' }),
  schema: z.strictObject({
    title: z.string().trim().min(1),
    question: z.string().trim().min(1),
    thread: z.enum(['steel-wire']).optional(),
    sources: z
      .record(
        z.string(),
        z.object({
          label: z.string().trim().min(1),
          name: z.string().trim().min(1),
          url: z.url({ protocol: /^https?$/ }),
        }),
      )
      .default({}),
  }),
});

export const collections = { projects, trails };
