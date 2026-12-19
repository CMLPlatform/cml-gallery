# AGENTS.md

Notes for coding agents working on cml-gallery. The `justfile` holds the repo-wide
commands; `just` lists them.

## Check

Run `just check` before you call a change done. It runs lint, Astro check, the unit
tests and the build. `just hooks` runs the repository and workflow checks from
`.pre-commit-config.yaml`. Lefthook installs the local git hooks; don't run
`prek install`.

## Test

`pnpm test` runs the unit tests. The browser checks are in the README's "Run locally".

## Docs

`README.md` holds setup and maintainer notes. `CONTRIBUTING.md` says how to add a
project entry. Record user-facing changes under `## Unreleased` in `CHANGELOG.md`.
