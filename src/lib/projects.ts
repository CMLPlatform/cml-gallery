import { type CollectionEntry, getCollection } from 'astro:content';
import { byFeaturedThenName, publishEntries } from './entry.ts';

/** Every entry without `draft: true`, featured first, then by name. */
export async function publishedProjects(): Promise<CollectionEntry<'projects'>[]> {
  return publishEntries(await getCollection('projects')).sort(byFeaturedThenName);
}
