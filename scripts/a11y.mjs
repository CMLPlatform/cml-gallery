#!/usr/bin/env node
/**
 * Runs axe (WCAG 2.2 AA) on every page of the built site, in light and dark,
 * and exits 1 on any violation. Backs the README's accessibility claims.
 *
 *   pnpm run build && pnpm exec astro preview &   # serves dist/ at the base path
 *   pnpm run test:a11y                            # defaults to http://localhost:4321/cml-gallery/
 *
 * Needs a Chromium for Playwright: `pnpm exec playwright install chromium`.
 */

import { readdir } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';

const root = process.argv[2] ?? 'http://localhost:4321/cml-gallery/';
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Every built page, as a path relative to the site root ('' is the home page).
const pages = (await readdir('dist', { recursive: true }))
  .filter((f) => f.endsWith('index.html'))
  .map((f) => f.replace(/index\.html$/, ''));

const browser = await chromium.launch();
let violations = 0;
let filterStates = 0;

async function audit(page, label) {
  const result = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  for (const v of result.violations) {
    console.log(`${label}: ${v.id} (${v.impact}) at ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    console.log(`  ${v.nodes[0].failureSummary?.split('\n').slice(1).join(' ').trim()}`);
  }
  violations += result.violations.length;
}

for (const colorScheme of ['light', 'dark']) {
  const context = await browser.newContext({ colorScheme });
  const page = await context.newPage();
  for (const path of pages) {
    await page.goto(new URL(path, root).href);
    await audit(page, `${colorScheme} /${path}`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(root);
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  if (await filters.isVisible()) {
    await filters.click();
    await audit(page, `${colorScheme} / with Filters open`);
    filterStates++;
    const topics = page.getByRole('button', { name: 'Topics', exact: true });
    if (await topics.isVisible()) {
      await topics.click();
      await audit(page, `${colorScheme} / with topic picker open`);
      filterStates++;
    }
  }
  await context.close();
}
await browser.close();
console.log(`axe: ${pages.length} page(s) × 2 colour schemes, ${filterStates} open filter states, ${violations} violation(s).`);
process.exit(violations ? 1 : 0);
