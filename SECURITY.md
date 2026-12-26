# Security

## Report a vulnerability

Report it privately: open the repository's **Security** tab and select
**Report a vulnerability**, or use
[this link](https://github.com/CMLPlatform/cml-gallery/security/advisories/new).
Don't open a public issue or pull request with the details: anyone can read
those before there is a fix.

If the Security tab has no **Report a vulnerability** button, private
reporting is switched off. Then open an issue titled "Security report" that
says only that you have a report and asks the maintainers to enable private
reporting. Put no details in it: no file, page, workflow or steps.

Please include in the private report:

- What the problem is and where it is: a file, a workflow or a dependency.
- Steps to reproduce it, or a proof of concept.
- The impact you expect, and the commit or page where you saw it.

The gallery is a prototype, maintained on a best-effort basis. There is no
fixed response time. A fix goes to `main` and deploys with the next build.

## Scope

The gallery is a static site on GitHub Pages. It has no server and no login.
The site itself stores no visitor data; the optional browser telemetry below
is the exception. These parts are in scope:

- **The site and its build.** This covers the code in this repository, the pages
  and files it builds, and the dependencies in `pnpm-lock.yaml` when a problem
  affects the gallery.
- **The content security policy.** Each page sets one in a `<meta>` tag. It
  blocks everything by default. It loads images, fonts, scripts and
  stylesheets only from the gallery itself, allows inline scripts and styles
  only by hash, and allows inline `style` attributes. It enforces Trusted
  Types, blocks form submissions and sets `base-uri 'none'`. A page with an
  `<Embed>` also allows frames from that embed's origin.
  A `<meta>` policy cannot set `frame-ancestors` or reporting, so other sites
  can still frame the gallery. A way to run script or load content that the
  policy should block is in scope.
- **MDX entries.** A `.mdx` file in `src/content/` runs as code when the site is
  built, in CI and in the deploy workflow. Review a pull request that adds or
  changes one as a code change, not as content.
- **Links in entries.** The entry schema in `src/lib/entry.ts` accepts only
  URLs that start with `https://` or `http://` for `links.repo`, `links.demo`,
  `links.docs`, `links.paper` and `resources`. `links.image` and
  `<Figure src>` accept only a path to a file under `public/`. A way to publish
  another scheme, such as `javascript:`, or an image from another site is in
  scope.
- **Embedded content.** `<Embed>` in an MDX entry loads another site in a
  sandboxed iframe that may run scripts. Its `src` must be an https URL on
  another origin than the gallery, or the build fails. Other pages on
  `cmlplatform.github.io` share the gallery's origin, so the build refuses
  them too. A way for an embed to
  escape that sandbox or act on the gallery's pages is in scope.
- **The workflows in `.github/workflows/`.** The `pull-request` job in
  `ingest.yml` has a token that can write to the repository and open pull
  requests. It runs no project code. It accepts from the read-only `draft` job
  only new `.md` files whose front matter has `draft: true`, and refuses
  anything else.
- **Optional browser telemetry.** When `PUBLIC_RUM_ENDPOINT` is set, pages send
  telemetry to an HTTPS proxy. Problems in what the script sends, or in the
  proxy setup that [docs/browser-telemetry.md](docs/browser-telemetry.md)
  describes, are in scope.

Out of scope:

- A vulnerability in a listed project's own software, data or website. Report
  it to that project.
- A problem in a dependency that doesn't affect the gallery. Report it upstream.
