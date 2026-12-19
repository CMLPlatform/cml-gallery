# How the gallery is built

The CML Project Gallery is a static [Astro](https://astro.build) site. There is no
server, no database and no client-side framework. Each project is one Markdown or MDX
file in `src/content/projects/`. A build turns those files into HTML and JSON in
`dist/`, and GitHub Actions publishes `dist/` to GitHub Pages at
<https://cmlplatform.github.io/cml-gallery/>.

```mermaid
flowchart LR
  subgraph content["Content in"]
    projects["src/content/projects/*.md, *.mdx"]
    trails["src/content/trails/*.mdx"]
  end

  config["src/content.config.ts"]
  entrySchema["entrySchema<br/>src/lib/entry.ts"]
  trailSchema["trail schema<br/>(in content.config.ts)"]
  published["publishedProjects()<br/>src/lib/projects.ts"]

  projects --> config
  trails --> config
  config --> entrySchema
  config --> trailSchema
  entrySchema --> published

  subgraph out["Build output"]
    index["catalogue<br/>index.astro"]
    projectPages["project pages<br/>projects/[slug].astro"]
    trailPages["trail pages<br/>trails/[slug].astro"]
    projectsJson["projects.json"]
    schemaJson["schema.json"]
    cslDownloads["citation downloads<br/>citations/[slug].csl.json"]
  end

  published --> index
  published --> projectPages
  published --> projectsJson
  published --> cslDownloads
  entrySchema --> schemaJson
  trailSchema --> trailPages

  citationsData["src/data/project-citations.json"]
  citationsData --> cslDownloads
  citationsData --> projectPages
  projectsJson -. "pnpm run citations" .-> citeScript["scripts/project-citations.mjs<br/>+ CiteSync"]
  citeScript --> citationsData

  discover["scripts/discover-project-media.mjs"]
  media["src/lib/project-media.json<br/>+ public/project-media/"]
  discover -. "human review" .-> media
  media --> index
  media --> projectPages

  presentation["src/lib/project-presentation.ts<br/>(worked examples)"]
  presentation --> index
  presentation --> projectPages

  index --> browser["src/scripts/filter.js<br/>search and filters in the browser"]

  github["GitHub repos with<br/>the cml-showcase topic"]
  openalex["OpenAlex / Zenodo records"]
  ingest["fetch-github-projects.mjs<br/>fetch-openalex-records.mjs<br/>(dedupe: ingest-entries.mjs,<br/>existing entries, ingest-skip.txt)"]
  github --> ingest
  openalex --> ingest
  projects -. "existing entries" .-> ingest
  ingest -- "validated by" --> entrySchema
  ingest --> ingestPr["ingest.yml opens a PR"]
  ingestPr -. "maintainer review" .-> projects

  out --> dist["dist/"]
  dist -- "deploy.yml" --> pages["GitHub Pages"]

  rum["Rum.astro<br/>(only if PUBLIC_RUM_ENDPOINT is set)"]
  rum -.-> proxy["HTTPS telemetry proxy"]
```

## Content in

[`src/content.config.ts`](../src/content.config.ts) defines two content collections.

`projects` loads every file in `src/content/projects/` that matches
`**/[^_]*.{md,mdx}`. Files whose names start with `_`, such as the templates, are not
loaded. Each file's frontmatter is validated by `entrySchema` in
[`src/lib/entry.ts`](../src/lib/entry.ts). A file that does not match fails the build
and names the field. An entry whose `name`, `summary`, `authors` or `tags` still starts
with `TODO` fails too, unless it has `draft: true`.

`trails` loads `src/content/trails/*.mdx`. Its schema is strict, so an unknown key fails
the build. It allows `title`, `question`, an optional `thread` and `sources`.

[`src/lib/projects.ts`](../src/lib/projects.ts) has `publishedProjects()`, which every
page and data file uses. It drops drafts and removes each `related` link that points to
an entry that is not published. Then it sorts featured entries first, and the rest by
name.

## Build output

| Output | Source |
|---|---|
| Catalogue, `/cml-gallery/` | [`src/pages/index.astro`](../src/pages/index.astro) |
| A page per project, `/cml-gallery/projects/<slug>/` | [`src/pages/projects/[slug].astro`](../src/pages/projects/%5Bslug%5D.astro) |
| A page per trail, `/cml-gallery/trails/<slug>/` | [`src/pages/trails/[slug].astro`](../src/pages/trails/%5Bslug%5D.astro) |
| Not-found page | [`src/pages/404.astro`](../src/pages/404.astro) |
| `projects.json`, every published entry | [`src/pages/projects.json.ts`](../src/pages/projects.json.ts), records from [`src/lib/export.ts`](../src/lib/export.ts) |
| `schema.json`, the entry schema as JSON Schema | [`src/pages/schema.json.ts`](../src/pages/schema.json.ts), from `entrySchema` |
| `citations/<slug>.csl.json`, one per cited project | [`src/pages/citations/[slug].csl.json.ts`](../src/pages/citations/%5Bslug%5D.csl.json.ts), from [`src/data/project-citations.json`](../src/data/project-citations.json) through [`src/lib/project-citations.ts`](../src/lib/project-citations.ts) |
| Share card `public/og.png` | rendered from [`docs/og-card/`](og-card/) with `pnpm run og-card` |

A project gets a citation download only when `project-citations.json` holds a citation
for that project's current DOI or GitHub repository. The project page shows the same
citation.

## In the browser

Every page works without JavaScript: the catalogue lists all published projects, and the
project pages and citation downloads are plain links. Three small scripts add to that.

- [`src/scripts/filter.js`](../src/scripts/filter.js) adds search and filters to the
  catalogue. It uses [`src/lib/search.ts`](../src/lib/search.ts) and
  [`src/lib/filter.ts`](../src/lib/filter.ts). The text it searches is built into each
  card at build time by [`src/lib/project-search.ts`](../src/lib/project-search.ts).
- [`src/scripts/share-results.js`](../src/scripts/share-results.js) copies a link to the
  current search and filters.
- [`src/scripts/theme.js`](../src/scripts/theme.js) applies the light or dark theme the reader picked.

## Curation

A maintainer runs these tasks by hand, or a scheduled workflow runs them. None of them
runs during a normal build.

- **Ingest.** [`scripts/fetch-github-projects.mjs`](../scripts/fetch-github-projects.mjs)
  finds public `CMLPlatform` repositories with the `cml-showcase` topic.
  [`scripts/fetch-openalex-records.mjs`](../scripts/fetch-openalex-records.mjs) finds
  Zenodo records by CML authors through [OpenAlex](https://openalex.org). Both use
  [`scripts/ingest-entries.mjs`](../scripts/ingest-entries.mjs) to skip anything an
  existing entry or [`scripts/ingest-skip.txt`](../scripts/ingest-skip.txt) already
  claims. Both validate each new file against `entrySchema` and write it with
  `draft: true`. Each Monday, or when a maintainer starts it,
  [`.github/workflows/ingest.yml`](../.github/workflows/ingest.yml) runs both and opens a
  pull request with the new drafts. The README section
  [Optional: automated ingestion](../README.md#optional-automated-ingestion) has the
  review steps.
- **Citations.** `pnpm run citations` builds the site, then
  [`scripts/project-citations.mjs`](../scripts/project-citations.mjs) reads
  `dist/projects.json` and looks up each project with `uvx citesync`. It writes
  `src/data/project-citations.json`, which a maintainer reviews and commits.
- **Media.** [`scripts/discover-project-media.mjs`](../scripts/discover-project-media.mjs)
  stages candidate icons and preview images in a directory you choose. A person checks
  each image and its reuse terms, then edits
  [`src/lib/project-media.json`](../src/lib/project-media.json) and copies the files to
  `public/project-media/`.
- **Worked examples.** The examples that the catalogue and project pages link to are
  curated by hand in
  [`src/lib/project-presentation.ts`](../src/lib/project-presentation.ts).
- **Search quality.** [`scripts/search-eval.mjs`](../scripts/search-eval.mjs) runs the
  reviewed queries in `scripts/search-queries*.json` against `dist/projects.json`. CI
  runs it with `--check`. [`scripts/search-benchmark.py`](../scripts/search-benchmark.py)
  compares search methods; see [search-benchmark.md](search-benchmark.md).

## Optional telemetry

The shared layout includes [`src/components/Rum.astro`](../src/components/Rum.astro). It
inlines [`src/scripts/rum.js`](../src/scripts/rum.js) only when `PUBLIC_RUM_ENDPOINT` is
set at build time. The script sends page-load timings and error locations to an HTTPS
proxy. With the variable unset, the site sends no telemetry.
[browser-telemetry.md](browser-telemetry.md) says what a record holds and how to turn it
on.

## Checks and deploy

| Workflow | When | What it runs |
|---|---|---|
| [`ci.yml`](../.github/workflows/ci.yml) | push to `main`, every PR | Biome lint, `astro check`, tests with coverage, build, `search-eval.mjs --check`, axe in light and dark (`scripts/a11y.mjs`), and `scripts/gallery-ui.mjs` in Chromium and Firefox |
| [`checks.yml`](../.github/workflows/checks.yml) | push to `main`, every PR | the prek suite from `.pre-commit-config.yaml`, and dependency review on PRs |
| [`deploy.yml`](../.github/workflows/deploy.yml) | push to `main`, by hand | builds the site and publishes it to GitHub Pages |

## Where to change what

| Task | File |
|---|---|
| Add or edit a project | a file in `src/content/projects/`; see [CONTRIBUTING.md](../CONTRIBUTING.md) |
| Add a research trail | a file in `src/content/trails/`; see [CONTRIBUTING.md](../CONTRIBUTING.md#adding-a-research-trail) |
| Add or change an entry field | `entrySchema` in [`src/lib/entry.ts`](../src/lib/entry.ts), then the templates and the field table in CONTRIBUTING.md |
| Change the catalogue | [`src/pages/index.astro`](../src/pages/index.astro), [`src/components/`](../src/components/), [`src/styles/catalogue.css`](../src/styles/catalogue.css) |
| Change a project page | [`src/pages/projects/[slug].astro`](../src/pages/projects/%5Bslug%5D.astro) |
| Change search or filters | [`src/lib/search.ts`](../src/lib/search.ts), [`src/lib/filter.ts`](../src/lib/filter.ts), [`src/scripts/filter.js`](../src/scripts/filter.js) |
| Add a worked example | [`src/lib/project-presentation.ts`](../src/lib/project-presentation.ts) |
| Add a project icon or preview | [`src/lib/project-media.json`](../src/lib/project-media.json), `public/project-media/` |
| Refresh citations | `pnpm run citations`, then review `src/data/project-citations.json` |
| Decline an ingested repo or DOI for good | [`scripts/ingest-skip.txt`](../scripts/ingest-skip.txt) |
| Change the page layout or theme | [`src/layouts/Base.astro`](../src/layouts/Base.astro), [`src/styles/global.css`](../src/styles/global.css) |
| Change the share card | [`docs/og-card/`](og-card/), then `pnpm run og-card` |
| Change the site URL | `site` and `base` in [`astro.config.mjs`](../astro.config.mjs) |
