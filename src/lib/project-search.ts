import citations from '../data/project-citations.json' with { type: 'json' };
import { sameDoi } from './doi.ts';
import type { ProjectType } from './entry.ts';
import { projectCitation } from './project-citations.ts';
import { projectEvidence, projectKind, topicLabel } from './project-presentation.ts';
import type { SearchRecord } from './search.ts';

interface SearchableProject {
  name: string;
  summary: string;
  authors: readonly string[];
  tags: readonly string[];
  type: ProjectType;
  links: { repo?: string; paper?: string };
  doi?: string;
  searchAliases?: readonly string[];
}

/** One search document for the rendered catalogue and the offline evaluator. */
export function projectSearchRecord(id: string, project: SearchableProject): SearchRecord {
  const { name, summary, authors, tags, doi, searchAliases } = project;
  const evidence = projectEvidence(id);
  const citedDoi = projectCitation(citations, id, project)?.DOI;
  return {
    name,
    search: [name, summary, ...authors, ...tags.map(topicLabel)].join(' ').toLowerCase(),
    searchDetails: [
      projectKind(project),
      evidence?.question,
      evidence?.takeaway,
      ...(evidence?.searchTerms ?? []),
    ].filter(Boolean).join(' '),
    searchAliases,
    doi,
    paperUrl: project.links.paper,
    repositoryUrl: project.links.repo,
    citationDoi: typeof citedDoi === 'string' && !sameDoi(citedDoi, doi) ? citedDoi : undefined,
  };
}
