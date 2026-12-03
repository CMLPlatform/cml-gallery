---
name: CML Project Gallery
description: A working index of tools for environmental research.
colors:
  paper: "#f7f5ef"
  field: "#fffcf7"
  ink: "#211f1a"
  secondary: "#56544b"
  rule: "#cec9be"
  control: "#8a8477"
  accent: "#3043a0"
  accent-hover: "#23347f"
  selection: "#dedff7"
  research-paper: "#e9ebfb"
  scenario-rise: "#9c4a2b"
  paper-dark: "#22211e"
  field-dark: "#2b2924"
  ink-dark: "#f4f0e5"
  secondary-dark: "#c3beb0"
  rule-dark: "#544f46"
  control-dark: "#958d7e"
  accent-dark: "#b7c1ff"
  accent-hover-dark: "#d3d9ff"
  selection-dark: "#3e4679"
  research-paper-dark: "#30375a"
  scenario-rise-dark: "#f7ad83"
typography:
  display:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(2.55rem, 6.25vw, 5.5rem)"
    fontWeight: 570
    lineHeight: 1.06
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.65rem, 3vw, 2.4rem)"
    fontWeight: 570
    lineHeight: 1.06
    letterSpacing: "-0.024em"
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.53
  label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.9rem"
    fontWeight: 400
    lineHeight: 1.53
  figure-title:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "1.55rem"
  figure-preview-title:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "1.2rem"
    lineHeight: 1.05
  figure-preview-label:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "0.84rem"
    lineHeight: 1.25
rounded:
  control: "0.22rem"
spacing:
  gutter: "clamp(1.25rem, 5vw, 4rem)"
  frame: "70rem"
  measure: "68ch"
  control-gap: "0.4rem"
  panel-inset: "0.75rem"
components:
  primary-action:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "0.4rem 0.9rem"
  primary-action-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.paper}"
  filter-trigger:
    textColor: "{colors.accent}"
    rounded: "{rounded.control}"
    padding: "0.44rem 0.63rem"
  filter-trigger-expanded:
    backgroundColor: "{colors.field}"
    textColor: "{colors.accent}"
  search-field:
    backgroundColor: "{colors.field}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0.36rem 0.62rem"
  filter-panel:
    backgroundColor: "{colors.field}"
    padding: "{spacing.panel-inset}"
  project-row:
    textColor: "{colors.ink}"
    padding: "0.88rem 0 0.95rem"
  project-reference:
    textColor: "{colors.ink}"
  masthead:
    textColor: "{colors.ink}"
---

# Design System: CML Project Gallery

## Overview

**Creative North Star: "A working research index"**

Projects read like short abstracts on a shared sheet of paper. The title and summary explain what a project does before type or credit asks the reader to interpret it.

The index helps readers compare records. A record gives the project more space and puts the best available destination before the longer explanation and reference details.

**Key Characteristics**

- Warm paper, quiet rules and one cobalt accent.
- Newsreader for titles and Atkinson Hyperlegible Next for reading, controls and credits.
- An unboxed register with a compact masthead shared across pages.

## Colors

Cobalt marks links, the lead destination, focus and the top edge of the masthead. The site follows the reader's system preference by default. The shared Theme control lets readers choose Light or Dark and remembers that override. Both palettes keep the same roles.

- **Paper and Field** separate the page canvas from controls, the open filter panel and code blocks.
- **Ink and Secondary** distinguish titles and body text from credits, captions, labels and counts.
- **Rule and Control** separate content and outline inputs, respectively.
- **Cobalt and Cobalt Hover** mark action. A project title starts in ink with a cobalt underline, then turns cobalt on hover or focus.
- **Selection** is the tinted background for selected text, not a second action colour.
- **Research paper** sets off the teardown figure and the selected scenario row. Cobalt marks decreases and copper marks increases in the scenario figure. Signed labels and the zero line carry the same meaning without colour.

## Typography

Newsreader Variable gives the headings the character of printed abstracts. Atkinson Hyperlegible Next keeps longer text and small labels clear.

- The project record title uses the display scale. The index heading has its own responsive size.
- The title scale sets project names in the register. Use sentence case for section headings, controls and metadata.
- Use the body scale for reading. Summaries have a tighter line height, and credits and reference labels use the smaller label scale.

## Layout

Use one centred frame with fluid gutters. A narrow screen stacks the compact introduction, puts credits below each summary and puts reference details after the article. Set the index heading to fit at most two lines at the supported widths. The search and Filters controls take the full available width at or below 35rem.

From 48rem, the introduction places its title and explanation side by side. The register gives type and credit a quiet column. Project records put the project details to the right of the article. Cap the article at the reading measure and let long names and links wrap.

## Elevation & Depth

Keep the page flat. Separate records, reference details and the footer with rules. The inset cobalt line marks the masthead without casting a shadow onto the page. The filter panel opens in the index flow, so it moves the records down instead of covering them.

## Shapes

Reserve the small control radius for fields, buttons and the filled project link. Register rows and reference sections have no enclosing border or background panel. Use a two-pixel ink rule to mark the start of the register and the end of the project header.

## Components

### Masthead

Put the linked gallery name next to “Prototype. Not an official CML site.” Keep the qualifier on both the index and project pages. Pair the identity with a native Theme select. Without JavaScript, the select is hidden and the system preference still applies.

### Index controls

Keep Search and Filters in a single row. Start with Filters and Topics collapsed, even for shared filter URLs. The filter button stays in its cell when the shallow panel opens below both controls. Use the available width for type and department selects and bound the height of the Topics list. Keep the first project in view when Filters opens. Show the count and any active filters as text. Let the panel settle on open in 140 ms, with no transition under reduced motion. Closing, searching and resetting are immediate. Keep the static register visible when JavaScript is unavailable.

### Register row

Start with the underlined name and a short summary. Group the type and credit together in smaller type. Separate rows with a single horizontal rule and leave the summary text unboxed.

### Research figures

Use a captioned figure when it lets readers see an actual observation or result. Keep the numbers and units in text and link to the source alongside the figure. The desktop index can preview one figure inside the relevant project row. The full figure stays on the project page at every width. In the scenario comparison, a labelled native select can highlight one region and explain its result. Keep the other results and the source visible, even without JavaScript.

### Project links

Give just the first available destination the filled cobalt treatment. Prefer a demo, then documentation, source code and a paper. Leave the other destinations as underlined links and let links wrap as needed.

### Project reference

Set author, department and any available type, licence, DOI and topics as labels and values. Use a left rule in the wide layout and a top rule when the reference follows the article. Keep visible keyboard focus on all controls and links.

## Do's and Don'ts

- Do let the project name and purpose lead each record.
- Do keep one filled destination and use underlined links for the rest.
- Do keep the shared prototype qualifier visible.
- Don't turn records into isolated cards or credits into badges.
- Don't let filters cover the results or move the trigger when they open.
