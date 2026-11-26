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

[![Screenshot of the gallery landing page: a searchable, filterable list of CML projects](docs/screenshot.png)](https://cmlplatform.github.io/cml-gallery/)

> **Proposal-stage prototype.** Built to demonstrate an approach for discussion with the institute. It is **not an official CML site**, and the gallery holds its first five entries.

## The idea

Contribution should be as cheap as possible. Adding a project is **one templated
Markdown file and a pull request** — no CMS, no login, no touching the site's
code. The site stays low-maintenance, and every change goes through normal Git
review.

The file *is* the contract: each entry is validated at build time against a typed
schema ([`src/lib/entry.ts`](src/lib/entry.ts)), so a malformed entry
fails the build with a clear message instead of shipping a broken card.

## Add a project

Copy [`_TEMPLATE.md`](src/content/projects/_TEMPLATE.md), fill it in, open a PR.
Full instructions: **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## Run locally

Requires **Node 24+**: the tests and the ingest script import TypeScript
directly, which Node 22.12 cannot do without a flag. CI runs Node 26.
Install [pnpm](https://pnpm.io/installation) before running the commands below.
The `packageManager` field pins pnpm 12.18.0 for local development and CI.
The `@emnapi/runtime` development dependency keeps Astro's checker on the same
1.x runtime as its WebAssembly bridge.

```bash
pnpm install --frozen-lockfile
pnpm run dev      # dev server with hot reload
pnpm run build    # production build to dist/ — also validates every entry
pnpm run preview  # serve the production build
pnpm run check    # astro check (types)
pnpm test         # unit tests
pnpm run og-card  # re-render public/og.png, the social card, from docs/og-card/
pnpm run test:a11y # axe on the built site; needs `pnpm run build`, `pnpm exec astro preview` and `pnpm exec playwright install chromium`
```

## Project layout

| Path | What it is |
| ---- | ---------- |
| [`src/lib/entry.ts`](src/lib/entry.ts) | The Zod schema — the ingestion contract, shared by the site and the ingest script. |
| [`src/content/projects/`](src/content/projects/) | One Markdown file per project. `_TEMPLATE.md` is the template. |
| [`src/pages/index.astro`](src/pages/index.astro) | Landing page: searchable, filterable project list. |
| [`src/pages/projects/[slug].astro`](src/pages/projects/) | Per-project detail page. |
| [`src/components/`](src/components/), [`src/scripts/filter.js`](src/scripts/filter.js) | Entry rows, filter bar, and the vanilla-JS filtering. |
| [`.github/workflows/`](.github/workflows/) | CI with pull request previews, deploy to GitHub Pages, optional ingestion. |

### Design notes

- **Astro static site**, typed content collections, **zero client framework**.
  Filtering and search are plain DOM over the server-rendered list, so the
  gallery still works with JavaScript disabled (the filter bar is hidden then).
- **Accessible by default:** semantic HTML, labelled and keyboard-navigable
  filters, visible focus, WCAG-AA contrast, and colourblind-safe (Okabe-Ito)
  category colours that are always paired with text. CI runs axe (WCAG 2.2 AA)
  on every built page in light and dark mode.
- **Fonts are self-hosted** (`@fontsource`), so fonts make no third-party
  requests. Optional browser telemetry sends data to the configured ingestion proxy.
- Images are lazy-loaded.

## Deploy

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and
publishes to **GitHub Pages** on every push to `main`.

Before the first deploy:

1. Set the URL in [`astro.config.mjs`](astro.config.mjs). Project site
   (`https://<org>.github.io/<repo>`): set `site` and `base: '/<repo>/'`. User/org
   site or custom domain: set `base: '/'`.
2. In repository settings, set **Pages → Build and deployment → Source** to
   **GitHub Actions**.

For Cloudflare Pages instead: build command `pnpm run build`, output directory
`dist/`.

### Pull request previews

Each open, non-draft pull request from a branch of this repo gets a public
[Workers Preview](https://developers.cloudflare.com/workers/previews/) named
`pr-<number>` on the `cml-gallery-preview` Worker (`wrangler.json`), at
`https://pr-<number>-cml-gallery-preview.<subdomain>.workers.dev`. The PR links it
as its `preview` deployment. CI's check job builds the copy with base `/`
(`PREVIEW_BASE`); the `preview` job uploads it with the locked `wrangler preview`.
Previews send `X-Robots-Tag: noindex`. Production stays on GitHub Pages: the Worker
gets no production deployment.

[`preview-retire.yml`](.github/workflows/preview-retire.yml) deletes the Preview
when the PR closes or turns draft. Marking it ready again or reopening it makes a
new one. Fork PRs run the checks only, without Cloudflare credentials.

Setup, in the CMLPlatform org (repository settings → Environments):

1. Create an environment named `preview`. Leave its deployment branches
   unrestricted: PR jobs run on `refs/pull/<number>/merge`.
2. Add two environment secrets: `CLOUDFLARE_ACCOUNT_ID`, and
   `CLOUDFLARE_API_TOKEN` for an account API token with **Workers Scripts: Edit**.

Without either secret, the preview and retire jobs end with a "skipped" notice.
So do Dependabot PRs, which cannot read environment secrets. The upload and
delete run `wrangler.json`, the script and the locked wrangler from the base
branch, so a change to them takes effect once it is on `main`.
As of 2026-11-26 the repo has no `preview` environment, so no preview has run yet.

## Browser telemetry

Browser telemetry stays disabled until `PUBLIC_RUM_ENDPOINT` names an approved
HTTPS ingestion proxy. See [the rollout and verification steps](docs/browser-telemetry.md).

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
draft's `authors` and `doi`.

[`scripts/fetch-openalex-records.mjs`](scripts/fetch-openalex-records.mjs) asks
[OpenAlex](https://openalex.org) for datasets and software on Zenodo whose
Leiden University authors give "Institute of Environmental Sciences" as their
affiliation, and writes one draft per record with its title, authors, DOI and
description. A record whose authors give only "Leiden University" is missed.
Zenodo gives each version its own DOI, so only the first record with a given
title is drafted. The summary starts as a `TODO`, because a record title rarely
says what the project is.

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
  when a file of its name already exists, or when it is listed in
  [`scripts/ingest-skip.txt`](scripts/ingest-skip.txt). Add a repo or DOI there
  to decline it for good; closing its draft PR alone does not stop the next run.

[`.github/workflows/ingest.yml`](.github/workflows/ingest.yml) runs this weekly
(and on demand), runs `astro check` on the drafts, and opens a pull request
with any new ones, so review happens through the same PR flow as everything
else. That PR is opened with the workflow's own token, so CI does not run on it
by itself. `main` requires the CI `check` to pass, so close and reopen the PR
(or push a commit to its branch) to start CI before merging. Delete that
workflow for hand-curation only.

## Context

This prototype is meant to start a conversation about shared research
infrastructure at CML. It overlaps with an AI4IE web-apps showcase, which could
later reuse the same template-and-PR ingestion approach.

## License

[MIT](LICENSE).
