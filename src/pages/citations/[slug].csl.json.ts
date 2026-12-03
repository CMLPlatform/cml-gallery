import type { APIRoute, GetStaticPaths } from 'astro';
import citations from '../../data/project-citations.json' with { type: 'json' };
import { projectCitation } from '../../lib/project-citations.ts';
import { publishedProjects } from '../../lib/projects.ts';

export const getStaticPaths: GetStaticPaths = async () => (await publishedProjects()).flatMap(({ id, data }) => {
  const citation = projectCitation(citations, id, data);
  return citation ? [{ params: { slug: id }, props: { citation } }] : [];
});

export const GET: APIRoute = ({ props }) =>
  new Response(`${JSON.stringify([props.citation], null, 2)}\n`, {
    headers: { 'Content-Type': 'application/vnd.citationstyles.csl+json' },
  });
