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
  detail-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(2.55rem, 6.25vw, 5.5rem)"
    fontWeight: 570
    lineHeight: 1.06
    letterSpacing: "-0.035em"
  record-title:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.65rem, 3vw, 2.4rem)"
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
Figure surfaces use a quiet blue tint. Signed labels and a zero line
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

Put Search and Filters side by side with at least 8 CSS pixels between
their 44-pixel targets. Filters opens in an overlay below the trigger.
Keep it inside the viewport from 320 CSS pixels and never move the
underlying register when it opens or closes. Test with an active saved topic,
not just an empty form.

From 48rem, give records a steady secondary column for type and authors.
Stack that column below the summary on narrow screens. On wider detail pages
put the reference alongside the article, and put it after the article in
reading order. Limit article prose to a comfortable reading measure rather
than filling its grid column.

## Elevation & Depth

Keep the index flat. Rules separate entries and the inset form field colours
distinguish the controls from the background. The Filters overlay uses a
soft shadow to separate it from the underlying register. The rest of the
page does not dim or move.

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

Start with Filters closed, even on a shared URL. Open one anchored Web
Awesome popover over the results, without shifting them. Keep native Project
type and Department pickers above the searchable topic list. Topic search
narrows only that list. Its Web Awesome checkboxes use 44-pixel rows with
a checkmark and sea-glass fill for selections. Close with the close button,
Escape, or a click outside. Results update as each filter changes, with no
submit step. Bundle only the components the catalogue uses, and theme them
with the Gallery’s existing colours.

Keep the unfiltered index browsable without JavaScript. Rank exact DOIs
and matching project names first and keep visual and keyboard order the
same. Clear Search and Clear filters are separate actions. Keep a single
strip of removable active filters so a long selection cannot push the
first result off a phone. Mark the number of active filters beside the
trigger. Back to results preserves the query and filters after a
related-project link. An empty result gives a direct Show all projects
action which resets both search and filters.

### Register row

Lead with the linked title and short purpose. Use an authentic icon where
one is approved. Leave the space out when there isn't one. Align type and
author, and mark proposals explicitly. On wide screens, a sourced data
example may sit between the summary and credits if its detail page also
carries it. If the example is too detailed for the row, link directly to
its figure on the record and give the standalone link a 44-pixel tap
target. Keep the credits aligned with the rest of the
register.

### Project record

Put the main action ahead of any preview. For a dataset with a DOI, lead
with its dataset record. Otherwise, prefer a demo, then documentation,
source code and a paper. Give readers separate jumps to the citation,
related projects and resources when available. Skip the citation jump
when the primary action already leads to the DOI.
Keep secondary links underlined and useful without icons. Show the citation, licence, relationships and resources as text.
Caption figures and keep the numbers or takeaway available as text.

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
