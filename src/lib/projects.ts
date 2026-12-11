import { type CollectionEntry, getCollection } from 'astro:content';
import { publishEntries } from './entry.ts';

/** Every entry without `draft: true`, featured first, then by name. */
export async function publishedProjects(): Promise<CollectionEntry<'projects'>[]> {
  return publishEntries(await getCollection('projects')).sort((a, b) => {
    if (a.data.featured !== b.data.featured) return a.data.featured ? -1 : 1;
    return a.data.name.localeCompare(b.data.name);
  });
}
