# Adding a project

Your project appears on the gallery when a single Markdown file describing it
lands in `src/content/projects/`. You never touch the site's code. The whole
flow is: **copy the template, fill it in, open a pull request.**

## Step by step

1. **Copy the template.**
   Duplicate [`src/content/projects/_TEMPLATE.md`](src/content/projects/_TEMPLATE.md)
   to a new file in the same folder. Name it after your project, lowercase with
   dashes, e.g. `material-flow-explorer.md`. (Files starting with `_` are
   ignored, which is why the template never shows up on the site.)

2. **Fill in the fields.** The frontmatter (between the `---` lines) holds the
   project details; the text below the second `---` is the longer description shown
   on the project's own page.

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
   | `links.image` | – | A preview image: a remote URL, or a file you add under `public/images/`. |
   | `related` | – | A list of related gallery filenames without the extension, such as `r9cam`. Only links to other published entries appear. |
   | `resources` | – | A list of extra public links. Each needs a `label` that names the resource and an HTTP or HTTPS `url`. Use this for a separate vocabulary, archive or source dataset. |
   | `featured` | – | `true` sorts the project to the front. Use sparingly. |

   Delete any optional field you don't need. Don't invent links or images you
   don't have.

   For an entry with both kinds of links, add this to its frontmatter:

   ```yaml
   related:
     - r9cam
   resources:
     - label: R9lab vocabulary
       url: https://github.com/simonvanlierde/r9lab-vocabulary
   ```

3. **Write the description** below the second `---`, in Markdown. A short
   paragraph or two: what it does, who it's for, why it exists.

4. **Check it (optional but nice).** If you have the repo cloned:

   ```bash
   pnpm install --frozen-lockfile
   pnpm run dev      # open the printed URL and find your project
   ```

   `pnpm run build` validates every entry against the schema: if a required
   field is missing or malformed, it fails with a message pointing at the file.

5. **Open a pull request.** Commit your new file and open a PR. A maintainer
   reviews and merges; the site rebuilds and deploys automatically.

## Before the official launch

The GitHub Pages demo may list already-public projects with a documented CML
contribution. Credit the team and link to the original project or deposit.
The gallery does not rehost the software or data. Set `status: proposal` to
mark a demo card that has not been confirmed for the official gallery.

Before launching on a domain of its own, ask the team behind each card whether
they want to be listed. Show them the proposed wording, credit, department and
links. Record their confirmation and remove `status: proposal` before listing
the card on the official site.
If a team declines or has not replied, keep its card in draft.

After launch, get the same confirmation before adding a new public card.

## Adding a picture, chart, or interactive element

- **A picture or static chart** works in any entry. In the Markdown text, put
  the file next to your entry and link it relatively
  (`![describe the image](./my-project/chart.png)` for
  `src/content/projects/my-project/chart.png`); the site resizes it for you.
  For the project detail image (`links.image`) or a `<Figure>`, put the file
  under `public/images/` and write `/images/my-project/chart.png`. A path
  starting with `/` only works in those two places: in Markdown text it would
  point outside the gallery. Images are lazy-loaded automatically.

- **An interactive chart, notebook, video, or dashboard** should stay hosted
  where it's maintained (your app, an Observable notebook, YouTube…) and be
  embedded by URL. To do that, save your entry as **`.mdx`** instead of `.md`
  and use the two built-in components (no import needed): see
  [`_TEMPLATE-with-media.mdx`](src/content/projects/_TEMPLATE-with-media.mdx):

  ```mdx
  <Embed src="https://observablehq.com/embed/@you/co2" title="CO₂ flows" ratio="16/9" />

  <Figure src="/images/my-project/results.svg" alt="Bar chart of yields" caption="Fig 1. Yields." />
  ```

  `<Embed>` loads the URL in a sandboxed, lazy iframe (`title` required for
  screen readers). `<Figure>` is a captioned image (`alt` required). The site
  deliberately doesn't run custom scripts or charting libraries — that would
  make it slower and every PR harder to review — so interactive content is
  embedded from its own host, not compiled in here.

## Finding a project icon or social preview

Register the project's `site` or GitHub `repo` in
[`src/lib/project-media.json`](src/lib/project-media.json). To check a new
project before registering it, pass `--site URL` or `--repo URL`.

```sh
media_stage=$(mktemp -d)
node scripts/discover-project-media.mjs activity-browser --stage "$media_stage"
```

With no `--stage`, the command prints the source URLs without downloading
the images. With `--stage`, it saves candidates in the specified directory,
reports their source and PNG dimensions, and leaves existing files alone.
Website icons and Open Graph cards are reported separately from the GitHub
owner avatar and repository share image. Check whether the avatar actually
represents the project and whether the GitHub card is custom or autogenerated.

Check the source and reuse terms before copying anything to
`public/project-media/<slug>/`. Prefer a small SVG icon or use a PNG if the
project provides a bitmap. Staged SVGs have an extra `.txt` suffix for source
review. Use a PNG preview (up to 200 KiB). Record paths and dimensions in the
manifest. For previews, record alt text and a source link. Set `showOnPage`
only if the preview helps explain the work. Credit the originals in
[`public/project-media/ATTRIBUTION.md`](public/project-media/ATTRIBUTION.md).
The Gallery serves reviewed local files. The command does not edit the manifest
or publish any candidates.

## Editing or removing a project

Editing is the same flow: change the file, open a PR. To remove a project,
delete its file. To temporarily hide one without deleting it, add `draft: true`
to its frontmatter.

## Tips

- **Reuse tags.** Before inventing a tag, glance at what existing projects use:
  shared tags make the filter far more useful.
- **Keep the summary to one line.** It tells readers what the project does in the index. The detail comes
  in the body.
- **No login, no CMS.** A file and a PR is the entire contribution mechanism, on
  purpose: it keeps the site low-maintenance and every change reviewable.
