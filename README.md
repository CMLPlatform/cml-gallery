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

A listing is a short description, checked in review, with links to the
project's own code, data or paper. It is not an endorsement, and the gallery is
not an official CML service. Every published entry is also available as
[`projects.json`](https://cmlplatform.github.io/cml-gallery/projects.json), and
the entry format as
[`schema.json`](https://cmlplatform.github.io/cml-gallery/schema.json).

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

Requires Node 22.23.4 or later, the oldest version Astro supports. CI uses
Node 26.
Install [pnpm](https://pnpm.io/installation) before running the commands below.
The `packageManager` field pins pnpm 12.18.0 for local development and CI.

Keep the exact `@emnapi/runtime` pin in `devDependencies`. `astro check` runs a
WebAssembly build that needs the 1.x runtime, and other dependencies pull in a
2.0 beta. Without the pin, pnpm can give `astro check` the wrong runtime.

```sh
pnpm install --frozen-lockfile
pnpm run check
pnpm test
pnpm run build
```

`pnpm install` also installs the Git hooks in [`lefthook.yml`](lefthook.yml).
`astro check` and Biome lint run before each commit. The unit tests
(`pnpm run test:unit`) run before each push. `pnpm run test:build` runs the
tests of the Astro build, and `pnpm test` runs both. With
[just](https://just.systems/) installed, `just check` runs the licence check,
lint, `astro check`, the tests, the build and the search evaluation, in that
order.

`pnpm run licenses` fails when a production dependency has a licence that this
MIT project cannot take. It allows LGPL only for sharp's prebuilt libvips
(`@img/sharp-*`), which runs at build time and does not ship, and the SIL Open
Font License only for the Fontsource fonts (`@fontsource*`).

After a build, `pnpm run test:weight` fails when a page goes over the download
budget for its page type. It counts what a first visit downloads: the gzip
size of HTML, CSS, JavaScript and SVG, and the file size of images and fonts.
[`scripts/page-weight.mjs`](scripts/page-weight.mjs) lists what it counts and
what it does not. CI runs it too.

The repository has a second set of checks in
[`.pre-commit-config.yaml`](.pre-commit-config.yaml). They do not run on commit
or push. They run typos, shellcheck, betterleaks (secrets), zizmor and
jactionlint (workflows), and file checks: YAML and TOML syntax, trailing
whitespace, line endings, final newlines, large files and merge-conflict
markers. Run them with `just hooks`. CI runs them in the `checks` workflow.

The repository checks and workflows come from a project template,
[simonvanlierde/project-templates](https://github.com/simonvanlierde/project-templates).
[Copier](https://copier.readthedocs.io/) renders that template and applies its
later releases. Each week, the `copier update` workflow looks for a new
template release and opens a pull request when it can apply it. The default
GitHub token cannot push changes to `.github/workflows/`. With that token, an update that
changes a workflow opens an issue with instructions for applying it locally.

To automate workflow changes too, follow the [update App setup](https://github.com/simonvanlierde/project-templates/blob/v0.19.0/docs/updates.md#the-update-app).
In this repository, create the `copier-update` environment under Settings →
Environments, and restrict its deployment branches to `main` before you add
the App credentials. Workflows in a pull request that the App opens run before
review and can read repository secrets. Enable the App only for template
releases you trust.

## Run locally

`pnpm run dev` starts the development server. `pnpm run preview` serves the
last build from `dist/` at `/cml-gallery/`.

The browser checks test whatever is in `dist/`, so build first:

```sh
pnpm exec playwright install chromium
pnpm run build
pnpm exec astro preview --background
pnpm run test:a11y
node scripts/gallery-ui.mjs
pnpm exec astro preview stop
```

`pnpm run test:a11y` runs axe on every built page in light and dark mode.
`scripts/gallery-ui.mjs` checks mobile layout, filtering, keyboard recovery and
browsing without JavaScript. Both use `http://localhost:4321/cml-gallery/`.
To use another port, pass the full URL as an argument, for example
`pnpm run test:a11y http://localhost:4413/cml-gallery/`. Outside CI,
`pnpm run test:a11y` stops when `dist/` is missing, or when a file in `src/` or
`public/` is newer than the build in `dist/`.

CI runs `gallery-ui.mjs` in Chromium and Firefox. To run it in Firefox, install
the browser with `pnpm exec playwright install firefox`, then run
`GALLERY_BROWSER=firefox node scripts/gallery-ui.mjs`.

Run `pnpm run og-card` to rebuild `public/og.png` from `docs/og-card/`.
The renderer checks the centred square crop and wide-frame text insets.

## Project layout

[docs/architecture.md](docs/architecture.md) shows how these parts fit together.

| Path | What it is |
| ---- | ---------- |
| [`src/lib/entry.ts`](src/lib/entry.ts) | The Zod schema — the ingestion contract, shared by the site and the ingest script. |
| [`src/content/projects/`](src/content/projects/) | One Markdown file per project. `_TEMPLATE.md` is the template. |
| [`src/content/trails/`](src/content/trails/) | One MDX file per research trail. |
| [`src/pages/index.astro`](src/pages/index.astro) | Landing page: searchable, filterable project list. |
| [`src/pages/projects/[slug].astro`](src/pages/projects/) | Per-project detail page. |
| [`src/pages/trails/[slug].astro`](src/pages/trails/) | Research trail page. |
| [`src/pages/projects.json.ts`](src/pages/projects.json.ts), [`src/pages/schema.json.ts`](src/pages/schema.json.ts) | `projects.json`, every published entry, and `schema.json`, the entry schema as JSON Schema. |
| [`src/pages/citations/`](src/pages/citations/) | A CSL JSON citation download per cited project. |
| [`src/data/`](src/data/) | `project-citations.json`, the reviewed citations that `pnpm run citations` writes. |
| [`src/components/`](src/components/), [`src/scripts/filter.js`](src/scripts/filter.js) | Project abstracts, filter controls, and the browser-side filtering. |
| [`scripts/`](scripts/) | Ingest, citation, media, search-evaluation, licence and page-weight scripts, and the browser checks. |
| [`.github/workflows/`](.github/workflows/) | CI, repository checks, deploy to GitHub Pages, optional ingestion, template updates, OpenSSF Scorecard, and an issue for a failed scheduled run. |

### Design notes

- **Astro static site**, typed content collections, no client framework.
- **Works without JavaScript.** Search, filters and result links that you can
  share need JavaScript. Without it, the full project list, the project pages
  and the citation downloads still work.
- **Accessible by default:** semantic HTML, labelled and keyboard-navigable
  filters, visible focus, and light and dark colour schemes. CI runs axe (WCAG 2.2 AA)
  on every built page in light and dark mode.
- **No third-party requests from the site's own code.** Fonts are self-hosted
  (`@fontsource`); [ATTRIBUTION.md](ATTRIBUTION.md) credits them. Only optional
  browser telemetry, which goes to the configured proxy, and an `<Embed>` that
  an entry adds load anything from another host. Each page's content security
  policy enforces this.
- **Datum and the wordmark** identify the Gallery. The default share card uses
  the same mark and fonts.

## Deploy

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds and
publishes to **GitHub Pages** on every push to `main`.

If the gallery ever moves to an official CML domain, first confirm that every
listed project's team agreed to its listing, as
[Before you submit](CONTRIBUTING.md#before-you-submit) asks for each entry.

To deploy a fork:

1. In [`astro.config.mjs`](astro.config.mjs), set `site` to
   `https://<owner>.github.io` and `base` to `'/<repo>/'`. For a custom domain,
   set `site` to that domain and `base` to `'/'`.
2. In the fork's settings, set **Pages → Build and deployment → Source** to
   **GitHub Actions**.

## Browser telemetry

Browser telemetry stays disabled until `PUBLIC_RUM_ENDPOINT` names an approved
HTTPS ingestion proxy. See [the rollout and verification steps](docs/browser-telemetry.md).

## Refresh project citations

Project pages show a citation, and offer it as a CSL JSON download, for each
project in [`src/data/project-citations.json`](src/data/project-citations.json).
The file is filled by [CiteSync](https://simonvanlierde.com/citesync/), a
command-line tool that builds a citation from a DOI or a GitHub repository.
Builds and page views read the file only. They never call a citation provider.

To refresh it, install [uv](https://docs.astral.sh/uv/) and run
`pnpm run citations`. The command builds the site, then looks up each entry in
`dist/projects.json` with `uvx citesync`:

- It uses the entry's own `doi`, or else its GitHub `links.repo`. An entry with
  neither is skipped. The DOI of a paper about the project is never used.
- For a Zenodo concept DOI, the listing keeps the concept DOI, and the citation
  uses the release DOI that Zenodo resolves at refresh time.
- When a look-up fails, the existing citation for that entry stays as it was,
  as long as the entry still has the same DOI or repository. The command then
  exits with a non-zero status.

Review the diff in `src/data/project-citations.json` before you commit it.
Run `pnpm run build` again to preview the new downloads.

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
DOI, so the first valid draft for a title takes that filename. Zenodo titles a
release of a GitHub repository `owner/repo: v1.2.0`. A `software` record whose
title has that form, with a version number after the colon, counts as such a
release. Those releases get one draft per `owner/repo`, from the newest
release, with `links.repo` set to the GitHub repository. They are skipped when
an entry already links to that repository, or when `scripts/ingest-skip.txt`
lists `owner/repo`. The summary
starts as a `TODO`, because a record title rarely says what the project is.
The OpenAlex importer uses basic pagination without an API key. It stops before
writing drafts if the result set exceeds 10,000 records, a page is incomplete,
or a work appears twice in the results.

Safeguards:

- Every generated entry gets **`draft: true`**, so it is **excluded from the
  built site** until a maintainer reviews it. Drafts preset `department` to
  `Industrial Ecology` and set a `type`. The maintainer fills in the `TODO`
  values: `authors` when no citation file named them, and the `summary` of an
  OpenAlex draft. They check the preset `department` and `type`, then remove
  the flag. Each draft is checked against the site's schema before it is
  written. The schema refuses an entry that still has a `TODO` author, name,
  summary or tag once `draft: true` is gone.
- The importers write each `<`, `[` and `\` from the upstream README or
  abstract as an HTML entity. HTML, Markdown links and images in a draft's
  description then show as literal text. Bare URLs still become links.
- **Nothing is drafted twice or overwritten.** A repo is skipped when an
  existing entry already links to it in `links.repo`, whatever the file is
  called. A record is skipped when an entry already has its `doi`.
- Either is also skipped when its project slug or filename is already in use,
  or when [`scripts/ingest-skip.txt`](scripts/ingest-skip.txt) lists it.
- To decline a repo or DOI for good, add it to `ingest-skip.txt`. Closing its
  draft pull request does not stop the next run from drafting it again.

[`.github/workflows/ingest.yml`](.github/workflows/ingest.yml) runs this weekly
(and on demand), runs `astro check` on the drafts, and opens a pull request
with any new ones, so review happens through the same PR flow as everything
else. When a scheduled run fails, the workflow opens an issue titled
"Weekly ingest failed", or comments on the open one. A maintainer with write
access reviews the ingest pull request:

1. In its merge box, select **Approve workflows to run**, then wait for the
   required CI `check` to pass. This only starts CI on the bot's branch. It
   approves no listing.
2. Copy the drafts you want to keep to a new branch from `main`. The next
   weekly run can overwrite the bot's branch, `auto/ingest-showcase`.
3. In each copied draft, fill in the `TODO` fields and check `department`,
   `authors` and `type`. Confirm with the project team that they agree to the
   listing, as [Before you submit](CONTRIBUTING.md#before-you-submit) asks.
4. Remove `draft: true` from each draft that is ready, then open your own pull
   request with those files.

A run that finds no new drafts closes the open ingest pull request and deletes
its branch.

For hand-curation only, remove the ingest workflow.

## Context

This prototype is meant to start a conversation about shared research
infrastructure at CML. It overlaps with an AI4IE web-apps showcase, which could
later reuse the same template-and-PR ingestion approach.

## License

[MIT](LICENSE).
