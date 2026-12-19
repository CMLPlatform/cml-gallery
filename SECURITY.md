# Security

## Report a vulnerability

Report it privately: open the repository's **Security** tab and select
**Report a vulnerability**, or use
[this link](https://github.com/CMLPlatform/cml-gallery/security/advisories/new).
Don't open a public issue or pull request for it: anyone can read those before
there is a fix.

Please include:

- What the problem is and where it is: a file, a workflow or a dependency.
- Steps to reproduce it, or a proof of concept.
- The impact you expect, and the commit or page where you saw it.

The gallery is a prototype, maintained on a best-effort basis. There is no
fixed response time. A fix goes to `main` and deploys with the next build.

## Scope

The gallery is a static site on GitHub Pages. It has no server, no login and no
stored visitor data. These parts are in scope:

- **The site and its build.** This covers the code in this repository, the pages
  and files it builds, and the dependencies in `pnpm-lock.yaml` when a problem
  affects the gallery.
- **MDX entries.** A `.mdx` file in `src/content/` runs as code when the site is
  built, in CI and in the deploy workflow. Review a pull request that adds or
  changes one as a code change, not as content.
- **Links in entries.** The entry schema in `src/lib/entry.ts` accepts only
  `http` and `https` URLs for `links.repo`, `links.demo`, `links.docs`,
  `links.paper` and `resources`. A way to publish another scheme, such as
  `javascript:`, is in scope.
- **Embedded content.** `<Embed>` in an MDX entry loads another site in a
  sandboxed iframe that may run scripts. A way for an embed to escape that
  sandbox or act on the gallery's pages is in scope.
- **The workflows in `.github/workflows/`.** The `pull-request` job in
  `ingest.yml` has a token that can write to the repository and open pull
  requests. It runs no project code. It only commits the drafts that the
  read-only `draft` job produced.
- **Optional browser telemetry.** When `PUBLIC_RUM_ENDPOINT` is set, pages send
  telemetry to an HTTPS proxy. Problems in what the script sends, or in the
  proxy setup that [docs/browser-telemetry.md](docs/browser-telemetry.md)
  describes, are in scope.

Out of scope:

- A vulnerability in a listed project's own software, data or website. Report
  it to that project.
- A problem in a dependency that doesn't affect the gallery. Report it upstream.
