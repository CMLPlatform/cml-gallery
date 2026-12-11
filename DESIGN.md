---
name: CML Project Gallery
description: A catalogue of environmental research projects. The work goes first.
colors:
  paper: "oklch(98.3% 0.008 243)"
  paper-dark: "oklch(19% 0.025 252)"
  field: "oklch(100% 0 0)"
  field-dark: "oklch(23% 0.03 251)"
  ink: "oklch(24% 0.045 251)"
  ink-dark: "oklch(95% 0.012 242)"
  secondary: "oklch(42% 0.045 248)"
  secondary-dark: "oklch(79% 0.034 243)"
  rule: "oklch(85% 0.025 240)"
  rule-dark: "oklch(36% 0.039 248)"
  control: "oklch(57% 0.056 244)"
  control-dark: "oklch(65% 0.058 241)"
  accent: "oklch(47% 0.151 249)"
  accent-dark: "oklch(80% 0.112 237)"
  accent-hover: "oklch(38% 0.131 253)"
  accent-hover-dark: "oklch(87% 0.091 231)"
  on-accent: "oklch(100% 0 0)"
  on-accent-dark: "oklch(19% 0.025 252)"
  selection: "oklch(92% 0.043 167)"
  selection-dark: "oklch(31% 0.061 172)"
  selection-ink: "oklch(33% 0.075 172)"
  selection-ink-dark: "oklch(88% 0.08 166)"
  selection-edge: "oklch(52% 0.095 170)"
  selection-edge-dark: "oklch(68% 0.111 169)"
  research-paper: "oklch(95% 0.023 230)"
  research-paper-dark: "oklch(25% 0.036 231)"
  scenario-rise: "oklch(46% 0.143 42)"
  scenario-rise-dark: "oklch(80% 0.117 50)"
  floating-shadow: "oklch(15% 0.035 250 / 18%)"
typography:
  index-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.65rem, 3.8vw, 2.45rem)"
    fontWeight: 570
    lineHeight: 1.06
    letterSpacing: "-0.035em"
  catalogue-results-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.5rem, 2.8vw, 2rem)"
    fontWeight: 570
    lineHeight: 1.06
  field-text:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  catalogue-intro:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "clamp(0.9rem, 2.05vw, 1.12rem)"
    fontWeight: 400
    lineHeight: 1.36
  detail-summary:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "clamp(1.12rem, 1.9vw, 1.48rem)"
    fontWeight: 400
    lineHeight: 1.4
  detail-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(2.2rem, 5vw, 4.65rem)"
    fontWeight: 570
    lineHeight: 1.06
    letterSpacing: "-0.035em"
  record-title:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.55rem, 2.85vw, 2.2rem)"
    fontWeight: 570
    lineHeight: 1.06
    letterSpacing: "-0.024em"
  masthead-wordmark:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    letterSpacing: "-0.035em"
  masthead-name:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.95rem"
    fontWeight: 400
    lineHeight: 1.15
  masthead-context:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.9rem"
    lineHeight: 1.2
    fontWeight: 400
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.0625rem"
    lineHeight: 1.53
    fontWeight: 400
  evidence-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.45rem, 2.4vw, 2.15rem)"
    fontWeight: 570
    lineHeight: 1.06
  reference-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.42rem, 2.3vw, 1.8rem)"
    fontWeight: 570
    lineHeight: 1.06
  filter-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "1.4rem"
    fontWeight: 570
    lineHeight: 1.06
    letterSpacing: "-0.02em"
rounded:
  floating-panel: "0.75rem"
  control: "0.45rem"
spacing:
  gutter: "clamp(1rem, 5vw, 4rem)"
  frame: "70rem"
  measure: "56ch"
---

# Design System: CML Project Gallery

## Overview

**Creative North Star: “The work goes first”**

Use the layout of a scientific index, with real evidence from the projects on
the same page as their names. A good row tells the reader what they could do
with the work before asking them to interpret its discipline. A good record
shows how to try, inspect or cite the work.

The gallery is a prototype, not an official institute site. Explain the scope
in one short introduction and link to CML. The catalogue itself is the
onboarding. Don't add a tour, a welcome card or a second call to action.

## Colors

Datum’s blue sky and green land carry the Gallery identity. In the
interface, blue marks links, focus, the register’s top rule and the primary
action. Sea-glass green shows an active choice, such as a filter chip or
checked topic. Cool paper
and navy text give both signals room to stand out. The dark theme keeps
the same roles with lighter blues and greens. Keep project marks in their
own colours.

Use paired OKLCH tokens and test the rendered contrast in both themes.
Use a quiet blue tint to mark the region selected in a comparison. Signed labels and a zero line
distinguish decreases from increases independently of blue and rust.

## Typography

Set headings in Newsreader and body text, controls and credits in Atkinson
Hyperlegible Next. Let Newsreader follow the rendered text size so the
small headings keep sturdier strokes and larger headings can use their
display shapes. Set the masthead as live text, with tightly spaced CML in
Atkinson Bold and a quieter Project Gallery on the same baseline. Keep the
introduction at the same left edge as the titles.
Use sentence case and resolve short orphaned lines when the browser supports
it. Don't split a project title or shorten an author name to fit a column.

## Layout

Use the centred 70rem frame. One compact heading names what readers can
find and introduces the catalogue directly, with the CML credit underneath.
Avoid a second Projects heading above search. The heading and credit each
fit within two lines from 320 CSS pixels at the default size. Let them wrap
at larger text sizes without line clamping.

Group labelled search, project types and More filters before the results.
Keep evidence links in the relevant project rows. Show measurements, captions
and sources on the record itself rather than in a separate catalogue feature.

From 48rem, give records a steady secondary column for type and authors.
Stack that column below the summary on narrow screens. On wider detail pages
put the reference alongside the article, and put it after the article in
reading order. Limit article prose to a comfortable reading measure rather
than filling its grid column.

## Elevation & Depth

Keep the index flat. Rules separate entries and the inset form field colours
distinguish the controls from the background. More filters is a disclosure
on wide screens and a native dialog on a phone. Keep its count and closing
action visible while the topics scroll.

## Shapes

Reserve the small radius for inputs and filled actions. Register rows,
reference sections and project figures don't need rounded containers.

Datum is the Gallery's mark. The cloud and wave share one opening in a
compact square. Keep the silhouette intact and the opening transparent.
Put scales, sample points and comparisons in figures where readers can
see what was measured.

## Components

### Masthead

Use the same Datum SVG for the tab icon and the 24 px mark beside the
linked Gallery name. The text names the link, so the adjacent image has
empty alt text. Keep the prototype qualifier next to the name. The mark
identifies this Gallery, not the institute. In forced colours use the same
silhouette in the system text colour.

Give the home link and theme button at least 44 CSS pixels of height.
The theme button cycles through System, Light and Dark. A monitor, sun or moon
shows the current choice. Name its current mode and next action. Follow the system preference when
JavaScript is off.

### Share card

The 1200 × 630 default card puts the Gallery name and Datum inside the
centre 630 × 630 pixels so a square thumbnail still identifies the Gallery.
Use the same SVG and fonts as the site. Keep the headline, description,
address and prototype qualifier at least 60 pixels from the frame edges
and set essential text at 36 pixels or larger. Check both the 255-pixel
wide frame and the 72–144 pixel square thumbnails. Keep project-specific
share art when it shows the project more clearly.

### Index controls

Start with More filters closed, including on shared URLs. Expose project
types and the Worked examples filter directly. Keep the Department and Topics
controls in More filters. Worked examples narrows the register to records with
an example link, without rearranging the page.
Topic search matches the displayed labels and their URL terms and can be
cleared without closing More filters. Keep selected
topics visible during search, using native checks, ruled rows and a tinted
selected state. Topic counts reflect the search and other filters before
topic selections are applied. Keep zero-count topics selectable. On phones,
keep the topic field and footer in place as matches change when there is room.
At enlarged text sizes, let the whole sheet scroll instead of clipping the field.
Keep the results action at the end of More filters and show a count in the phone
dialog while the catalogue is covered. Escape closes More filters and
restores focus.

Keep the unfiltered catalogue browsable without JavaScript. Rank exact
project and release DOIs first. Also recognise listed paper DOIs and GitHub
repository web and HTTPS clone links. Keep visual and keyboard order the same.
A filtered view with matches offers Copy results link, or Open the shareable
view when clipboard support is unavailable. Include search and filter parameters,
leaving out tracking parameters and the previous record jump.
Clear search and Clear filters are separate. Back to results restores the
query, filters and originating record even after a related-project link.
An empty result offers Show all projects. Offer to clear only the search
or only the filters when that change would restore results. Enter from a
non-empty search focuses the first match or moves to the results heading
when there is no match.

### Register row

Lead with the linked title and short purpose. Use an authentic icon where
one is approved. Align type and author. Mark a listing under review without
implying the project is unreleased. Link to evidence from a row when the
record has it, but keep the register easy to scan.

### Project record

Use one primary external action. A dataset with a DOI leads to its record.
Otherwise, prefer a working tool, then documentation, source or a paper.
Place local section jumps just after the project heading and primary action,
then the worked example before the long prose. Label licence-only sections
separately from citation sections.

Put CSL JSON downloads and plain-text copying, when supported, immediately
under the citation heading. Keep the readable reference, DOI and known reuse
terms in the same section.
Say what the citation and licence cover when they apply to different
outputs. Give related links a short explanation of the relationship.
Caption figures and keep numbers and takeaways available as text. Link to the
start of the worked example so the question and context are visible. Topics
in a record link to the heading of the matching catalogue results. Without
JavaScript, explain at that heading that the full catalogue is shown instead.

Keep navigation and result order still. A rule marks an intentional jump into
a worked example. It appears immediately with reduced motion. In a regional comparison, the newly
selected row can tint briefly while the values and explanation update
immediately. With reduced motion, show the tint immediately too.

A social share image can identify the project or show its work. Show it
inside the article only if it illustrates the work and adds to the text.
Serve reviewed project media locally. Don't turn social cards into the
catalogue's layout.

## Do's and Don'ts

- Do let researchers read the catalogue by scanning name, purpose and kind.
- Do give curious readers a worked example when the project has one.
- Do link “Institute of Environmental Sciences (CML)” to Leiden University.
- Don't add decorative marks where a project has no approved logo.
- Don't hide the prototype qualifier or make proposed work look official.
