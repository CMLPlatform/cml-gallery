type Project = { doi?: string; links: { repo?: string } };
const GITHUB_REPO = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/i;
const TRAILING_SLASH = /\/$/;

export function citationSource({ doi, links }: Project) {
  if (doi) return doi.toLowerCase();
  return links.repo && GITHUB_REPO.test(links.repo)
    ? links.repo.replace(TRAILING_SLASH, '')
    : undefined;
}

export type CitationSnapshot = Record<string, { source: string; citation: Record<string, unknown> }>;

export function projectCitation(snapshot: CitationSnapshot, id: string, project: Project) {
  const match = Object.hasOwn(snapshot, id) ? snapshot[id] : undefined;
  return match && match.source === citationSource(project) ? match.citation : undefined;
}
