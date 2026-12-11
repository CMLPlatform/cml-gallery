import manifest from './project-media.json' with { type: 'json' };

type Image = { path: string; width: number; height: number };
type Media = { icon?: Image; preview?: Image & { alt: string; source: string; showOnPage?: boolean; caption?: string } };

export function projectMedia(slug: string): Media | undefined {
  const projects: Readonly<Record<string, Media>> = manifest;
  return Object.hasOwn(projects, slug) ? projects[slug] : undefined;
}
