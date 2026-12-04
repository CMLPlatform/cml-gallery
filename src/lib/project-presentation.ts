export const projectKindLabels = {
  software: 'Software',
  data: 'Dataset',
  model: 'Model',
  other: 'Resource guide',
} as const;

export function projectKind({ type }: { type: keyof typeof projectKindLabels }): string {
  return projectKindLabels[type];
}

const topicLabels = new Map([
  ['brightway', 'Brightway'],
  ['eeio', 'environmentally extended input–output (EEIO)'],
  ['exiobase', 'EXIOBASE'],
  ['grafana', 'Grafana'],
  ['input-output-analysis', 'input–output analysis'],
  ['opentelemetry', 'OpenTelemetry'],
  ['raspberry-pi', 'Raspberry Pi'],
]);

export function topicLabel(tag: string): string {
  return topicLabels.get(tag) ?? tag.replaceAll('-', ' ');
}

export interface Evidence {
  question: string;
  takeaway: string;
  sourceLabel: string;
  sourceUrl: string;
  anchor: string;
  previewKind?: 'teardown' | 'scenario';
  searchTerms?: readonly string[];
  summaryLink?: string;
  figureTitle?: string;
  imageCropStart?: number;
}

export const teardownParts = [
  { label: 'Cooling fan', grams: 24 },
  { label: 'Copper heatsink', grams: 28 },
] as const;

export const scenarioRegions = [
  { name: 'Rest of Europe', place: 'the rest of Europe', change: -0.03 },
  { name: 'China', place: 'China', change: -0.02 },
  { name: 'United States', place: 'the United States', change: 0.01 },
] as const;

export const signedChange = (change: number): string =>
  `${change < 0 ? '−' : '+'}${Math.abs(change).toFixed(2)}%`;

const researchEvidence = new Map<string, Evidence>([
  ['r9lab', {
    question: 'What’s inside a laptop?',
    takeaway: 'A teardown records each part’s materials and weight.',
    sourceLabel: 'R9lab teardown 464',
    sourceUrl: 'https://app.r9lab.io/products/464',
    anchor: 'teardown',
    summaryLink: 'See the laptop teardown',
    previewKind: 'teardown',
    figureTitle: 'Inside a laptop',
    searchTerms: teardownParts.map(({ label }) => label),
  }],
  ['ramascene', {
    question: 'What changes when an industry uses more recycled steel?',
    takeaway: 'Compared with the baseline, modelled emissions from electrical machinery fell slightly in two regions and rose in a third.',
    sourceLabel: 'Donati et al. (2021), section 4.3',
    sourceUrl: 'https://doi.org/10.1111/jiec.13046',
    anchor: 'steel-scenario',
    summaryLink: 'See the recycled-steel scenario',
    previewKind: 'scenario',
    figureTitle: 'Using more recycled steel in electrical machinery',
    searchTerms: scenarioRegions.map(({ name }) => name),
  }],
  ['ramascene-explorer', {
    question: 'Where do the emissions from what Germany buys occur?',
    takeaway: 'In the Explorer’s 2011 example, 49% of Germany’s consumption footprint came from emissions released abroad.',
    sourceLabel: 'RaMa-Scene Explorer',
    sourceUrl: 'https://simonvanlierde.com/ramascene-explorer/',
    anchor: 'project-preview',
    summaryLink: 'See the emissions map',
  }],
  ['ai4ie-resource-hub', {
    question: 'Which AI methods are used in industrial ecology?',
    takeaway: 'In this reading list, tabular machine learning has the most links across fields, followed by large language models.',
    sourceLabel: 'View full-size methods map',
    sourceUrl: 'https://ai4ie.org/og.png',
    anchor: 'project-preview',
    summaryLink: 'See the methods map',
    imageCropStart: 356,
  }],
]);

export function projectEvidence(id: string): Evidence | undefined {
  return researchEvidence.get(id);
}

export function projectSearchDetails(id: string, data: Parameters<typeof projectKind>[0]): string {
  const evidence = projectEvidence(id);
  return [
    projectKind(data),
    evidence?.question ?? '',
    evidence?.takeaway ?? '',
    evidence?.figureTitle ?? '',
    ...(evidence?.searchTerms ?? []),
  ].filter(Boolean).join(' ');
}

const demos = new Map<string, { label: string; url?: string }>([
  ['r9lab', { label: 'Browse teardown records', url: 'https://app.r9lab.io/products' }],
  ['ramascene', { label: 'Open the scenario tool' }],
  ['ramascene-explorer', { label: 'Open the emissions explorer' }],
  ['pesticide-atlas', { label: 'Open the pesticide atlas' }],
  ['ai4ie-resource-hub', { label: 'Browse the AI4IE guide' }],
]);

export function projectDemoLabel(id: string, name: string): string {
  return demos.get(id)?.label ?? `Open ${name}`;
}

export function projectDemoUrl(id: string, fallback: string | undefined): string | undefined {
  return demos.get(id)?.url ?? fallback;
}

const relationships = new Map([
  ['r9lab/r9cam', 'Photograph parts at the workbench and send the images to R9lab.'],
  ['r9cam/r9lab', 'Record what each part is made of, with the photos captured by r9cam.'],
  ['ramascene/ramascene-explorer', 'Explore published RaMa-Scene results without running the model.'],
  ['ramascene-explorer/ramascene', 'See the model used to generate the published scenarios.'],
]);

export function projectRelationship(from: string, to: string): string | undefined {
  return relationships.get(`${from}/${to}`);
}
