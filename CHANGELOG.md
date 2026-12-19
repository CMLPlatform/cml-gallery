# Changelog

All notable changes to the gallery are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- A catalogue page with search by name, topic, DOI or GitHub URL, filters for
  type, department and topic, a Worked examples filter, and result links you
  can share. Without JavaScript, the full list still shows (#45).
- Project pages with one main link, worked examples, related projects and extra
  resources, and a citation to copy as text or download as CSL JSON (#45).
- Research trails, starting with recycled steel in electrical machinery (#47).
- `projects.json` with every published entry and `schema.json` with the entry
  schema, for reuse by other tools (#9).
- Twelve published project entries and a share card for link previews (#25,
  #32, #33, #45).
- A weekly pull request of draft entries from `CMLPlatform` repositories with
  the `cml-showcase` topic and from CML records on Zenodo, found through
  OpenAlex (#32).
- Optional browser telemetry, off unless `PUBLIC_RUM_ENDPOINT` is set at build
  time. See [docs/browser-telemetry.md](docs/browser-telemetry.md) (#26).
- A script that finds project icons and preview images for a maintainer to
  review (#45).
- Browser checks in Chromium and Firefox in CI, next to the axe accessibility
  checks (#45).

### Changed

- pnpm replaces npm for installs, CI and ingestion (#27).
- Repository checks and weekly updates now come from the project template (#35).

### Fixed

- Ingestion no longer stops on malformed CodeMeta authors (#30).
- Ingestion reads every result page, refuses incomplete provider results, and
  validates each draft before it writes it (#46).
