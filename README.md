# CML Project Gallery

[![CI](https://github.com/CMLPlatform/cml-gallery/actions/workflows/ci.yml/badge.svg)](https://github.com/CMLPlatform/cml-gallery/actions/workflows/ci.yml)
[![Deploy](https://github.com/CMLPlatform/cml-gallery/actions/workflows/deploy.yml/badge.svg)](https://github.com/CMLPlatform/cml-gallery/actions/workflows/deploy.yml)
[![codecov](https://codecov.io/gh/CMLPlatform/cml-gallery/branch/main/graph/badge.svg)](https://codecov.io/gh/CMLPlatform/cml-gallery)
[![Built with Astro](https://img.shields.io/badge/built%20with-Astro-BC52EE?logo=astro&logoColor=white)](https://astro.build)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Website](https://img.shields.io/website?url=https%3A%2F%2Fcmlplatform.github.io%2Fcml-gallery%2F)](https://cmlplatform.github.io/cml-gallery/)

A prototype public gallery for the software, data, and models built at the
**Institute of Environmental Sciences (CML)**, Leiden University, so colleagues
can showcase their work in one place.

**Live demo: [cmlplatform.github.io/cml-gallery](https://cmlplatform.github.io/cml-gallery/)**

[![Screenshot of the gallery landing page: search, filters and a browsable project list](docs/screenshot.png)](https://cmlplatform.github.io/cml-gallery/)

> **Proposal-stage prototype.** Built to demonstrate an approach for discussion with the institute. It is **not an official CML site**.

## The idea

Contribution should be as cheap as possible. Adding a project is **one templated
Markdown file and a pull request** — no CMS, no login, no touching the site's
code. The site stays low-maintenance, and every change goes through normal Git
review.

The file *is* the contract: each entry is validated at build time against a typed
schema ([`src/lib/entry.ts`](src/lib/entry.ts)), so a malformed entry
fails the build with a clear message instead of publishing an incomplete entry.

## Add a project

Copy [`_TEMPLATE.md`](src/content/projects/_TEMPLATE.md), fill it in, open a PR.
Full instructions: **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## Development

Requires **Node 24+**: the tests and the ingest script import TypeScript
directly, which Node 22.12 cannot do without a flag. CI runs Node 26.
Install [pnpm](https://pnpm.io/installation) before running the commands below.
The `packageManager` field pins pnpm 12.18.0 for local development and CI.
The `@emnapi/runtime` development dependency keeps Astro's checker on the same
1.x runtime as its WebAssembly bridge.

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm test
pnpm run build
```

Lefthook runs Astro check and Biome before a commit and the unit tests before
a push. With [just](https://just.systems/) and [prek](https://prek.j178.dev/)
installed, run `just hooks` for the repository and workflow checks run by CI.
Each week, Copier checks for a new project-template tag. It opens a pull request
when it can apply the update. With the default GitHub token, an update that
changes a workflow opens an issue with instructions for applying it locally.

To automate workflow changes too, follow the [update App setup](https://github.com/simonvanlierde/project-templates/blob/v0.17.0/docs/updates.md#the-update-app).
In this repository, create the `copier-update` environment under Settings →
Environments and restrict deployment branches to `main` before adding the
App credentials. Enable the App only for template releases you trust. Workflows
in a pull request that the App opens in this repository can run before review
and access repository secrets. For other templates, keep the default token and
review workflow changes locally before opening a pull request.

## Run locally

`pnpm run dev` starts the development server. After a build, `pnpm run preview`
serves the production site at `/cml-gallery/`. To run the light and dark axe
checks, install Chromium with `pnpm exec playwright install chromium`, then
run `pnpm run test:a11y` while the preview server is running.
Run `node scripts/gallery-ui.mjs` against the same preview to check mobile layout,
filtering, keyboard recovery and browsing without JavaScript.
CI runs those browser checks in Chromium and Firefox. To run the Firefox
checks locally, install it with `pnpm exec playwright install firefox` and set
`GALLERY_BROWSER=firefox` when running the script.

Run `pnpm run og-card` to rebuild `public/og.png` from `docs/og-card/`.
The renderer checks the centred square crop and wide-frame text insets.

## Project layout

| Path | What it is |
| ---- | ---------- |
| [`src/lib/entry.ts`](src/lib/entry.ts) | The Zod schema — the ingestion contract, shared by the site and the ingest script. |
| [`src/content/projects/`](src/content/projects/) | One Markdown file per project. `_TEMPLATE.md` is the template. |
| [`src/pages/index.astro`](src/pages/index.astro) | Landing page: searchable, filterable project list. |
| [`src/pages/projects/[slug].astro`](src/pages/projects/) | Per-project detail page. |
| [`src/components/`](src/components/), [`src/scripts/filter.js`](src/scripts/filter.js) | Project abstracts, filter controls, and the browser-side filtering. |
| [`.github/workflows/`](.github/workflows/) | CI, deploy to GitHub Pages, optional ingestion. |

### Design notes

- **Astro static site**, typed content collections, no client framework.
  The catalogue opens with grouped search and filters above the project list.
  Search by name, topic, DOI or listed GitHub repository URL. Use Worked
  examples to find project records that show the research in practice.
  Copy a results link to share your search and filters. Without JavaScript, the full
  list, project records and citation downloads remain available.
  Each record separates its main destination from its example, citations
  and resources. Copy a readable citation as plain text or download its CSL JSON.
- **Accessible by default:** semantic HTML, labelled and keyboard-navigable
  filters, visible focus, and light and dark colour schemes. CI runs axe (WCAG 2.2 AA)
  on every built page in light and dark mode.
- **Fonts are self-hosted** (`@fontsource`), so fonts make no third-party
  requests. Optional browser telemetry sends data to the configured ingestion proxy.
- **Datum and the wordmark** identify the Gallery. The default share card uses
  the same mark and fonts.

## Deploy

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and
publishes to **GitHub Pages** on every push to `main`.
Before moving to the official domain, follow the
[project opt-in checklist](CONTRIBUTING.md#before-you-submit).

Before the first deploy:

1. Set the URL in [`astro.config.mjs`](astro.config.mjs). Project site
   (`https://<org>.github.io/<repo>`): set `site` and `base: '/<repo>/'`. User/org
   site or custom domain: set `base: '/'`.
2. In repository settings, set **Pages → Build and deployment → Source** to
   **GitHub Actions**.

For Cloudflare Pages instead: build command `pnpm run build`, output directory
`dist/`. No Cloudflare config is included here.

## Browser telemetry

Browser telemetry stays disabled until `PUBLIC_RUM_ENDPOINT` names an approved
HTTPS ingestion proxy. See [the rollout and verification steps](docs/browser-telemetry.md).

## Refresh project citations

Run `pnpm run citations` with [uv](https://docs.astral.sh/uv/) installed.
The refresh uses CiteSync to look up each published entry by its project DOI
or public GitHub repository. It skips entries without either identifier and
never substitutes the DOI of a paper about the project. A Zenodo concept DOI
stays on the project listing. The citation uses the DOI for the release that
Zenodo resolves at refresh time. Review the diff in
`src/data/project-citations.json` before committing it. A failed look-up leaves
an existing citation for the same source intact and exits with a nonzero status.
Rebuild after reviewing the diff to preview the new downloads. Normal builds
and page views serve these files without calling citation providers.

## Optional: automated ingestion

Hand-authored entries are the primary path. As an **optional** supplement, a
separate script can surface repositories automatically:

```bash
pnpm run ingest                                   # write new drafts from both sources
node scripts/fetch-github-projects.mjs --dry-run # preview without writing
node scripts/fetch-openalex-records.mjs --dry-run
```

[`scripts/fetch-github-projects.mjs`](scripts/fetch-github-projects.mjs) fetches
public repositories in the `CMLPlatform` org that carry the **`cml-showcase`**
topic and writes one draft entry per repo, derived from its description,
homepage, topics, licence, and README excerpt. When the repo has a
`CITATION.cff` (or else a `codemeta.json`), its authors and DOI fill the
draft's `authors` and `doi`. The importer stops if GitHub returns incomplete
results or the search exceeds GitHub's 1,000-result limit.

[`scripts/fetch-openalex-records.mjs`](scripts/fetch-openalex-records.mjs) asks
[OpenAlex](https://openalex.org) for datasets and software on Zenodo whose
Leiden University authors give "Institute of Environmental Sciences" as their
affiliation, and writes one draft per record with its title, authors, DOI and
description. A record whose authors give only "Leiden University" is missed.
The importer checks newer records first. Zenodo gives each version its own
DOI, so the first valid draft for a title takes that filename. The summary
starts as a `TODO`, because a record title rarely says what the project is.
The OpenAlex importer uses basic pagination without an API key. It stops before
writing drafts if the result set exceeds 10,000 records, a page is incomplete,
or a work appears twice in the results.

Safeguards:

- Every generated entry gets **`draft: true`**, so it is **excluded from the
  built site** until a maintainer reviews it, fills in the TODO fields
  (`department`, and `authors` when no citation file named them), and removes
  the flag. Each draft is checked
  against the site's schema before it is written, and the schema refuses an
  entry that still has a `TODO` author, name, summary or tag once `draft: true`
  is gone.
- **Nothing is drafted twice or overwritten:** a repo is skipped when an
  existing entry already links to it in `links.repo` (whatever the file is
  called), and a record when an entry already has its `doi`. Either is skipped
  when its project slug or filename is already in use, or when it is listed in
  [`scripts/ingest-skip.txt`](scripts/ingest-skip.txt). Add a repo or DOI there
  to decline it for good; closing its draft PR alone does not stop the next run.

[`.github/workflows/ingest.yml`](.github/workflows/ingest.yml) runs this weekly
(and on demand), runs `astro check` on the drafts, and opens a pull request
with any new ones, so review happens through the same PR flow as everything
else. On an automated PR, a maintainer with write access selects **Approve
workflows to run** in the merge box, then waits for the required CI `check`
to pass. Starting CI does not approve any entry for publication. The workflow
can replace its draft branch on the next run. Copy the entries you want to
review to a branch from `main`, then edit them and open a separate PR. For
hand-curation only, remove the ingest workflow.

## Context

This prototype is meant to start a conversation about shared research
infrastructure at CML. It overlaps with an AI4IE web-apps showcase, which could
later reuse the same template-and-PR ingestion approach.

## License

[MIT](LICENSE).
