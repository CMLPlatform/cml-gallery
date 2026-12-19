# Adding a project

Propose a listing by adding one Markdown file to `src/content/projects/`.
You don't need to change the site's code. The file arrives as a pull request:
a request on GitHub to add your change, which a maintainer reviews before it
goes live.

Stuck? [Open an issue](https://github.com/CMLPlatform/cml-gallery/issues/new).

## Add a project on GitHub, without Git

1. Open [`src/content/projects`](https://github.com/CMLPlatform/cml-gallery/tree/main/src/content/projects)
   on GitHub.
2. Select **Add file → Create new file**.
3. Name the file after your project, such as `material-flow-explorer.md`.
4. Paste the contents of [`_TEMPLATE.md`](src/content/projects/_TEMPLATE.md),
   then fill it in as [Step by step](#step-by-step) describes.
5. Commit the file. GitHub saves it in a copy of the repository under your
   account and then opens the pull request form. Submit it.

## Before you submit

- List software, data, models or other resources that are already public and
  have a documented CML contribution. Link to the original project or deposit
  and credit the people who made it. The Gallery does not host their files.
- Agree on the listing, wording, credit, department and links with the project
  team. If the team has not replied or declines, keep the entry in draft.
  Maintainers ask for the team's confirmation in the pull request.

## Step by step

1. **Copy the template.**
   1. Copy [`src/content/projects/_TEMPLATE.md`](src/content/projects/_TEMPLATE.md)
      to a new file in the same folder.
   2. Name the file after your project, in lower case with dashes, such as
      `material-flow-explorer.md`. Only `.md` and `.mdx` files directly in
      `src/content/projects/` are entries. A file whose name starts with `_`
      or `.` is not, so the template never shows on the site.
   3. Replace the values that start with `TODO`: `name`, `summary` and
      `authors`.
   4. Set `department` and `type`, and replace the sample `tags` with your
      own. The template fills them with example values.
   5. Uncomment the optional fields you need, and delete the rest.

   The build fails while `name`, `summary`, `authors` or `tags` still starts
   with `TODO`, unless the entry has `draft: true`.

2. **Fill in the fields.** The front matter (the block between the two `---`
   lines at the top of the file) holds the project details. The text below the
   second `---` is the longer description shown on the project's own page.

   | Field | Required | Notes |
   |-------|----------|-------|
   | `name` | ✔ | Project title. |
   | `summary` | ✔ | One line, ≤160 characters. Shown under the title. |
   | `authors` | ✔ | A list; at least one name. |
   | `department` | ✔ | `Industrial Ecology` or `Environmental Biology`. |
   | `type` | ✔ | `software`, `data`, `model`, or `other`. |
   | `tags` | – | Keywords in lower case with dashes (`open-data`). They power the tag filter, so reuse existing ones where you can. |
   | `searchAliases` | – | Short alternative names or phrases someone could type on their own, such as `DPP`. Use tags for broader subjects. |
   | `license` | – | The SPDX licence id, e.g. `MIT`, `Apache-2.0`, `CC-BY-4.0`. |
   | `doi` | – | The project's **own** DOI, bare: `10.5281/zenodo.1234567`. For software or data on Zenodo, use the concept DOI, which covers every version. |
   | `links.repo` | – | Source repository URL. |
   | `links.demo` | – | Live demo / hosted app URL. |
   | `links.docs` | – | Documentation URL. |
   | `links.paper` | – | A paper **about** the project: paste its DOI URL (`https://doi.org/…`). |
   | `links.image` | – | A preview image: a path that starts with `/` to a file you add under `public/`, such as `/images/my-project.png` for `public/images/my-project.png`. Use only letters, digits, `_`, `-`, `.` and `/`. The build refuses a web URL, a path that starts with `//` and a `..` segment. |
   | `related` | – | A list of related gallery filenames without the extension, such as `r9cam`. Only links to other published entries appear. |
   | `resources` | – | A list of extra public links. Each needs a `label` that names the resource and an HTTP or HTTPS `url`. Use this for a separate vocabulary, archive or source dataset. |
   | `featured` | – | `true` sorts the project to the front. Use sparingly. |
   | `status` | – | Leave it out. Maintainers set `proposal` while they review a listing, and the site then shows "Gallery listing under review". |
   | `draft` | – | `true` keeps the entry off the site. Remove it only after you replace every `TODO` value. |

   Delete any optional field you don't need. Don't invent links or images you
   don't have. Each web link, in `links` and in `resources`, starts with
   `https://` or `http://` in lower case, or the build fails.

   For an entry with both kinds of links, add this to its front matter:

   ```yaml
   related:
     - r9cam
   resources:
     - label: Material vocabulary
       url: https://example.org/vocabulary
   ```

3. **Write the description** below the second `---`, in Markdown. A short
   paragraph or two: what it does, who it's for, why it exists.

   To link another gallery entry from your text:

   1. Save your entry as `.mdx` instead of `.md`.
   2. Add the other entry's filename, without the extension, to `related`.
   3. Put a `<RelatedProject>` where the link goes:

      ```mdx
      <RelatedProject slug="r9cam" relatedIds={props.relatedIds} fallback="r9cam captures teardown photos">See how r9cam captures teardown photos</RelatedProject>.
      ```

   `slug` is the other entry's filename. Copy `relatedIds={props.relatedIds}`
   as it is: it tells the component which related entries are published.
   When the other entry is published, readers see a link with the text between
   the tags. When it is not, they see the `fallback` text without a link.

4. **Check it locally (optional).** With the repo cloned:

   ```bash
   pnpm install --frozen-lockfile
   pnpm run dev      # open the printed URL and find your project
   ```

   `pnpm run build` validates every entry against the schema: if a required
   field is missing or malformed, it fails with a message pointing at the file.

5. **Open a pull request.** Commit your new file and open a PR. A maintainer
   reviews and merges; the site rebuilds and deploys automatically.

## Adding a Research Trail

1. Copy [the recycled-steel trail](src/content/trails/recycled-steel.mdx) to a
   new MDX file in `src/content/trails/`. Use lowercase words and hyphens
   in the filename. For example, `material-recovery.mdx` creates
   `/cml-gallery/trails/material-recovery/`.
2. Replace the `title` and `question`. Remove `thread: steel-wire` to use
   the default thread.
3. Replace the copied stops with your own `<TrailStop title="…">` blocks.
   Put all prose and figures inside those blocks. Leave a blank line after
   the opening tag and before the closing tag so MDX renders the Markdown.
4. Replace the copied sources. For each credit, add a `label`, `name`, and
   full web `url` under `sources`. Refer to its key in the stop, for example
   `source={props.sources.dataset}`. Cite the exact dataset version when
   applicable. Omit the source prop on stops without a credit.
5. Run `just check`.
6. Start `pnpm run preview` and open the new trail at its URL.
7. Run the [browser checks](README.md#run-locally) to verify the stop list.

Nothing on the site links to a trail yet. A new trail is reachable only at its
URL until a maintainer links to it from a project entry.

## Adding media to a project entry

- **A picture or static chart in the text** works in any project entry. Put
  the file in a folder next to your entry and link it with a relative path:
  `![describe the image](./my-project/chart.png)` for
  `src/content/projects/my-project/chart.png`. The site resizes the image and
  serves it as WebP.
- **The project detail image (`links.image`) and a `<Figure>`** take a path
  that starts with `/` to a file under `public/`: write
  `/images/my-project/chart.png` for `public/images/my-project/chart.png`.
  The build refuses a web URL, a relative path, a path that starts with `//`,
  a backslash or a `..` segment there. In Markdown text,
  a path that starts with `/` would point outside the gallery.

- **An interactive chart, notebook, video, or dashboard** should stay hosted
  where it's maintained (your app, an Observable notebook, YouTube…) and be
  embedded by URL. To do that, save your entry as **`.mdx`** instead of `.md`
  and use `<Embed>` and `<Figure>`. They need no import, like
  `<RelatedProject>` above.
  [`_TEMPLATE-with-media.mdx`](src/content/projects/_TEMPLATE-with-media.mdx)
  shows both:

  ```mdx
  <Embed src="https://observablehq.com/embed/@you/co2" title="CO₂ flows" ratio="16/9" />

  <Figure src="/images/my-project/results.svg" alt="Bar chart of yields" caption="Fig 1. Yields." />
  ```

  `<Embed>` loads the URL in a sandboxed, lazy iframe (`title` required for
  screen readers). Its `src` must be an https URL on another origin than the
  gallery, or the build fails. Every page on `cmlplatform.github.io` shares the
  gallery's origin, so the build refuses those too. The page's content security
  policy then allows frames from that one origin. `<Figure>` is a captioned image (`alt` required).
  The site
  deliberately doesn't run custom scripts or charting libraries — that would
  make it slower and every PR harder to review — so interactive content is
  embedded from its own host, not compiled in here.

## Adding a sourced example

Start with a question the project can answer and give one result with its
units, scope and source. If a number can be mistaken for a forecast, describe
what it measures. Keep the example's text available without JavaScript.

A worked example is not part of the entry file. Maintainers add it to
[`src/lib/project-presentation.ts`](src/lib/project-presentation.ts), and the
catalogue then links straight to it on the project page. To propose one,
describe the question, the result and its source in your pull request.

## Finding a project icon or social preview

A project's icon and social preview are stored in the gallery and served from
it. The discovery script finds candidates, and a person decides which to use.
The script never edits the manifest and never publishes an image.

1. Add the project's `site` or GitHub `repo` to
   [`src/lib/project-media.json`](src/lib/project-media.json). To try a project
   before you add it, pass `--site URL` or `--repo URL` in the next step.
2. Stage the candidates in a scratch directory:

   ```sh
   media_stage=$(mktemp -d)
   node scripts/discover-project-media.mjs activity-browser --stage "$media_stage"
   ```

   Without `--stage`, the script prints the image URLs and downloads nothing.
   With it, the script saves the candidates there, reports each source and PNG
   size, and leaves existing files alone. It lists website icons and Open Graph
   cards apart from the GitHub owner avatar and repository share image.
3. Check each candidate. Does the avatar represent the project? Is the GitHub
   card made for the project, or generated by GitHub? Do the reuse terms let
   the gallery copy it?
4. Copy the files you keep to `public/project-media/<slug>/`. Prefer a small SVG
   icon, or a PNG when the project has only a bitmap. Use a PNG preview of at
   most 200 KiB.
5. Remove the `.txt` suffix from each SVG you copied. Staged SVGs end in `.txt`
   so you read their source first.
6. In `project-media.json`, record each file's path, width and height. For a
   preview, also record `alt` text and its `source` link. Set `showOnPage` only
   when the preview helps explain the work.
7. For a new or replaced preview PNG with `showOnPage` set, run
   `node scripts/preview-webp.mjs`. It writes a full-size `.webp` and an
   800-pixel-wide `-800w.webp` beside each preview PNG that has `showOnPage`,
   and the project page serves those. Both WebP files must exist and stay under
   64 KiB. A preview without `showOnPage` has no WebP files. Otherwise the unit
   tests fail.
8. Credit the originals in
   [`public/project-media/ATTRIBUTION.md`](public/project-media/ATTRIBUTION.md).

## Editing or removing a project

Editing is the same flow: change the file, open a PR. To remove a project,
delete its file. To temporarily hide one without deleting it, add `draft: true`
to its front matter.

If your project is listed and you want its listing corrected or taken down
without editing the file yourself, open a
[Correct or remove a listing](https://github.com/CMLPlatform/cml-gallery/issues/new?template=listing.yml)
issue.

## Changing the site's code

Product and design rules live in [PRODUCT.md](PRODUCT.md) and
[DESIGN.md](DESIGN.md). [docs/architecture.md](docs/architecture.md) shows which
file does what. A change to the code follows these rules:

- **It comes with a test.** Add a `node:test` file next to the module you change
  (`src/lib/*.test.ts` or `scripts/*.test.mjs`). For a change to a page, a
  component or a browser script, add a case to
  [`scripts/gallery-ui.mjs`](scripts/gallery-ui.mjs). A new page needs no extra
  step for accessibility: [`scripts/a11y.mjs`](scripts/a11y.mjs) checks every
  page in `dist/`.
- **Biome sets the code style.** Run `pnpm run lint` and `pnpm run format`.
  `astro check` and typos also run on every change.
- **No client framework and no third-party requests.** Pages are static HTML
  with small scripts, and fonts are self-hosted.
- **Run `just check` and `just hooks` before you push.** The
  [README](README.md#development) says what each runs.
- **Show UI changes.** Add light and dark screenshots to the pull request.

## Tips

- **Reuse tags.** Before inventing a tag, glance at what existing projects use:
  shared tags make the filter far more useful.
- **Keep the summary to one line.** It tells readers what the project does in the index. The detail comes
  in the body.
- **No login, no CMS.** A file and a PR is the entire contribution mechanism, on
  purpose: it keeps the site low-maintenance and every change reviewable.
