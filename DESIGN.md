---
name: CML Project Gallery
description: A catalogue of environmental research projects. The work goes first.
colors:
  paper: "#eef1e8"
  paper-dark: "#202521"
  field: "#f8faf4"
  field-dark: "#292f2a"
  ink: "#202922"
  ink-dark: "#f1f1e4"
  secondary: "#4c584e"
  secondary-dark: "#c3cabe"
  rule: "#c7cbbd"
  rule-dark: "#505c52"
  control: "#758174"
  control-dark: "#8c9a8d"
  accent: "#23604c"
  accent-dark: "#a7d6bb"
  accent-hover: "#174634"
  accent-hover-dark: "#c2e8d0"
  selection: "#daeadc"
  selection-dark: "#384e41"
  research-paper: "#e6ede1"
  research-paper-dark: "#303e34"
  scenario-rise: "#9c4a2b"
  scenario-rise-dark: "#f7ad83"
typography:
  index-heading:
    fontFamily: "Newsreader Variable, Georgia, serif"
    fontSize: "clamp(1.9rem, 6.6vw, 3.55rem)"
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
  body:
    fontFamily: "Atkinson Hyperlegible Next, system-ui, sans-serif"
    fontSize: "1.0625rem"
    lineHeight: 1.53
    fontWeight: 400
rounded:
  control: "0.22rem"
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

The catalogue uses a cool green-grey ground. Pine marks links, the register's
top rule, the lead action and focus. Credits and captions are quieter than the
project description. Both themes preserve those roles.

Keep the research figures distinct from the controls. Pale green separates
figure surfaces from the page. Signed labels and the zero line distinguish
decreases from increases even when you can't see the pine and rust accents.
Keep third-party project marks in their own colours.

## Typography

Set headings in Newsreader and body text, controls and credits in Atkinson
Hyperlegible Next. Keep the introduction at the same left edge as the titles.
Use sentence case and resolve short orphaned lines when the browser supports
it. Don't split a project title or shorten an author name to fit a column.

## Layout

Use the centred 70rem frame. The opening heading and its explanation each
fit within two lines from 320 CSS pixels at the default font size. At larger
text sizes let them wrap naturally. Don't use line clamping to meet the
target.

Put Search and Filters side by side. With Filters open, a complete first
project summary must fit on a 320 × 680 viewport without scrolling. At
390 × 844 the same holds with Topics open. Test with an active saved topic,
not just an empty form.

From 48rem, give records a steady secondary column for type and authors.
Stack that column below the summary on narrow screens. On wider detail pages
put the reference alongside the article, and put it after the article in
reading order. Limit article prose to a comfortable reading measure rather
than filling its grid column.

## Elevation & Depth

Keep the index flat. Rules separate entries and the inset form field colours
distinguish the controls from the background. Opening Filters moves the
results down a short distance. It never covers them.

## Shapes

Reserve the small radius for inputs and filled actions. Register rows,
reference sections and project figures don't need rounded containers.

## Components

### Masthead

Put the linked gallery name and the prototype qualifier on every page. The
theme picker shows a sun or moon for the displayed appearance and offers
System, Light and Dark in a native control. Use the system preference when
JavaScript is off. Keep the control keyboard-accessible and its touch target
at least 44 CSS pixels.

### Index controls

Start with Filters and Topics collapsed, even on a shared URL. Use two
columns for Type and Department when they fit and bound the height of Topics.
Show the count and selected filters in text. Keep the unfiltered index
browsable without JavaScript. Rank exact DOIs and matching project names first and keep
the visual order and keyboard order the same. Clear Search and Clear filters
are separate actions. Keep a single strip of removable active filters
so a long selection cannot push the first result off a phone. Show the
number of active filters beside the trigger. Keep Topics
in two columns on phones, and label the panel action Close filters when
there are no results. Back to results preserves the query and filters
after a related-project link.

### Register row

Lead with the linked title and short purpose. Use an authentic icon where
one is approved. Leave the space out when there isn't one. Align type and
author, and mark proposals explicitly. On wide screens, a sourced data
example may sit between the summary and credits if its detail page also
carries it. Keep the credits aligned with the rest of the register.

### Project record

Put the main action ahead of any preview. For a dataset with a DOI, lead
with its dataset record. Otherwise, prefer a demo, then documentation,
source code and a paper. Add a jump to related work or resources if present.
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
