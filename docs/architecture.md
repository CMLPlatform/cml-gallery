# How the gallery is built

The CML Project Gallery is a static [Astro](https://astro.build) site. There is no
server, no database and no client-side framework. Each project is one Markdown or MDX
file in `src/content/projects/`. A build turns those files into HTML and JSON in
`dist/`, and GitHub Actions publishes `dist/` to GitHub Pages at
<https://cmlplatform.github.io/cml-gallery/>.

```mermaid
flowchart TB
  projects["Project entries"] --> schema["Entry schema"]
  trails["Research trails"] --> trailSchema["Trail schema"]
  schema --> published["Published projects"]
  schema --> schemaJson["schema.json"]
  published --> pages["Catalogue, project pages<br/>and citation downloads"]
  published --> projectsJson["projects.json"]
  trailSchema --> trailPages["Trail pages"]
  extras["Citations, media<br/>and examples"] --> pages
```

## Content in

[`src/content.config.ts`](../src/content.config.ts) defines two content collections.

`projects` loads the files in `src/content/projects/` that match `[^_.]*.{md,mdx}`:
`.md` and `.mdx` files at the top level of the folder whose names start with neither `_`
nor `.`. The templates start with `_`, so they are not loaded. Files in subfolders are
not entries; a subfolder can hold an entry's images. Each file's front matter is
validated by `entrySchema` in [`src/lib/entry.ts`](../src/lib/entry.ts). A file that does not match fails the build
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
project pages and citation downloads are plain links. Four small scripts add to that.

- [`src/scripts/filter.js`](../src/scripts/filter.js) adds search and filters to the
  catalogue. It uses [`src/lib/search.ts`](../src/lib/search.ts) and
  [`src/lib/filter.ts`](../src/lib/filter.ts). The text it searches is built into each
  card at build time by [`src/lib/project-search.ts`](../src/lib/project-search.ts).
- [`src/scripts/share-results.js`](../src/scripts/share-results.js) copies a link to the
  current search and filters.
- [`src/scripts/theme.js`](../src/scripts/theme.js) applies the light or dark theme the reader picked.
- [`src/scripts/catalogue-loading.js`](../src/scripts/catalogue-loading.js) reserves
  space for the catalogue's controls, and for filters saved in the URL, until the filter
  script has loaded.

Each page carries a Content-Security-Policy in a `<meta>` tag, set in
[`astro.config.mjs`](../astro.config.mjs). It blocks everything by default, loads images,
fonts, scripts and stylesheets only from the site itself, and allows inline scripts and
styles by hash and inline `style` attributes. It enforces Trusted Types, blocks form
submissions and sets `base-uri 'none'`. A page with an `<Embed>` also allows that
embed's origin in `frame-src`. A `<meta>` policy cannot set `frame-ancestors` or
reporting, so other sites can still frame the gallery. Every page except the 404 page
has a `<link rel="canonical">` to its own URL.
[`scripts/rum-build.test.mjs`](../scripts/rum-build.test.mjs) builds the site and checks
each page's exact set of directives, the hash of every inline script and style, and the
canonical link.

## Curation

A maintainer runs these tasks by hand, or a scheduled workflow runs them. None of them
runs during a normal build.

```mermaid
flowchart TB
  github["GitHub repos tagged<br/>cml-showcase"] --> ingest["Ingest scripts"]
  zenodo["Zenodo records<br/>found through OpenAlex"] --> ingest
  known["Existing entries<br/>and the skip list"] -. "skip" .-> ingest
  ingest -- "drafts checked<br/>by the entry schema" --> pr["Weekly pull request"]
  pr -. "maintainer review" .-> entries["Project entries"]
  json["projects.json"] -- "pnpm run citations" --> citesync["CiteSync"]
  citesync --> citations["Reviewed citations"]
  discover["Media discovery"] -. "human review" .-> media["Project media"]
```

- **Ingest.**
  - [`scripts/fetch-github-projects.mjs`](../scripts/fetch-github-projects.mjs) finds
    public `CMLPlatform` repositories with the `cml-showcase` topic.
    [`scripts/fetch-openalex-records.mjs`](../scripts/fetch-openalex-records.mjs) finds
    Zenodo records by CML authors through [OpenAlex](https://openalex.org).
  - Both skip anything that an existing entry already claims, which they read through
    [`scripts/ingest-entries.mjs`](../scripts/ingest-entries.mjs), or that
    [`scripts/ingest-skip.txt`](../scripts/ingest-skip.txt) lists. `parseSkipList` in
    `fetch-github-projects.mjs` reads the skip list. Both validate each new file against
    `entrySchema` and write it with `draft: true`.
  - Each Monday, or when a maintainer starts it,
    [`.github/workflows/ingest.yml`](../.github/workflows/ingest.yml) runs both and opens
    a pull request with the new drafts. The README section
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
  `public/project-media/`. For each preview shown on a page (`preview.showOnPage`),
  [`scripts/preview-webp.mjs`](../scripts/preview-webp.mjs) writes the WebP copies that
  the page serves in a `<picture>`.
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
proxy. The build then adds the endpoint's origin to the policy's `connect-src`. With the
variable unset, the site sends no telemetry.
[browser-telemetry.md](browser-telemetry.md) says what a record holds and how to turn it
on.

## Checks and deploy

```mermaid
flowchart TB
  main["Push to main"] --> build["Astro build"]
  build --> site["Built site"]
  site -- "deploy workflow" --> pages["GitHub Pages"]
  pages --> browser["Visitor's browser"]
  browser -. "only with<br/>PUBLIC_RUM_ENDPOINT" .-> proxy["HTTPS telemetry proxy"]
```

| Workflow | When | What it runs |
|---|---|---|
| [`ci.yml`](../.github/workflows/ci.yml) | push to `main`, every PR | `pnpm run licenses` (production dependency licences against the allow-list in `scripts/check-licenses.mjs`), Biome lint, `astro check`, tests with coverage, build, `pnpm run test:weight`, `search-eval.mjs --check`, axe in light and dark (`scripts/a11y.mjs`), and `scripts/gallery-ui.mjs` in Chromium and Firefox |
| [`checks.yml`](../.github/workflows/checks.yml) | push to `main`, every non-draft PR | the prek suite from `.pre-commit-config.yaml`, with the prek version that `pnpm-lock.yaml` pins, and dependency review, which skips while the repository's dependency graph is off |
| [`deploy.yml`](../.github/workflows/deploy.yml) | push to `main`, by hand | builds the site and publishes it to GitHub Pages |
| [`scorecard.yml`](../.github/workflows/scorecard.yml) | weekly, push to `main`, branch protection changes | OpenSSF Scorecard, which rates the repository's supply-chain practices |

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
| Change the content security policy | `security.csp` in [`astro.config.mjs`](../astro.config.mjs), then the expected directives in [`scripts/rum-build.test.mjs`](../scripts/rum-build.test.mjs) |
| Change a page-weight budget | `budgets` in [`scripts/page-weight.mjs`](../scripts/page-weight.mjs) |
| Change the page layout or theme | [`src/layouts/Base.astro`](../src/layouts/Base.astro), [`src/styles/global.css`](../src/styles/global.css) |
| Change the share card | [`docs/og-card/`](og-card/), then `pnpm run og-card` |
| Change the site URL | `site` and `base` in [`astro.config.mjs`](../astro.config.mjs) |
