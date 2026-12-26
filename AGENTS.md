# AGENTS.md

Rules for anyone editing cml-gallery that the code does not show. `just` lists the
repo-wide commands.

## Commands

- `just check`: the license check, lint, Astro check, all tests, the build and the search
  check, in CI's order. Run it before you call a change done.
- `just hooks`: the repository and workflow checks in `.pre-commit-config.yaml`.
- `pnpm test`: all tests. `pnpm run test:unit` skips the slow `*-build.test.mjs`
  files, which run full Astro builds.

`pnpm install` installs the git hooks through lefthook. Don't run `prek install`.

## Browser checks

`pnpm run test:a11y` and `scripts/gallery-ui.mjs` test whatever is in `dist/`, so run
`pnpm run build` first.

## Entries

Project entries are data that a maintainer reviews before merge. An entry the project
team has not agreed to, or one with TODO placeholders, needs `draft: true`: drafts stay
out of the built site. `CONTRIBUTING.md` says how to add one.
