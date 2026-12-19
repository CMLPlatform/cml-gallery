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

import { readdirSync, statSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright';
import { assertTrailStops, verifySteelTrail } from './steel-trail-browser.mjs';

const root = process.argv[2] ?? 'http://localhost:4321/cml-gallery/';

// The page list comes from the local dist/ whatever URL is passed, so a stale build would
// pass. Dotfiles (editor swap files, .DS_Store) and directories are ignored. CI builds in
// the step before.
if (!process.env.CI) {
  const built = statSync('dist/index.html', { throwIfNoEntry: false })?.mtimeMs;
  if (built === undefined) {
    console.error('dist/ is missing. Run pnpm run build first.');
    process.exit(1);
  }
  for (const dir of ['src', 'public']) {
    const stale = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile() && !f.name.startsWith('.'))
      .map((f) => join(f.parentPath, f.name))
      .find((f) => (statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0) > built);
    if (stale) {
      console.error(`${stale} is newer than dist/. Run pnpm run build first.`);
      process.exit(1);
    }
  }
}

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Every built page, as a path relative to the site root ('' is the home page).
const pages = (await readdir('dist', { recursive: true }))
  .filter((f) => f === '404.html' || f.endsWith('index.html'))
  .map((f) => f.replace(/index\.html$/, ''));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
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

async function openPage(page, path) {
  const url = new URL(path, root);
  const is404 = path === '404.html';
  const response = await page.goto(url.href);
  if (!response?.ok() && !(is404 && response?.status() === 404)) {
    throw new Error(`Cannot audit ${url.href}: HTTP ${response?.status() ?? 'no response'}`);
  }
  const main = page.getByRole('main');
  const notFound = main.getByRole('heading', { name: 'Page not found', exact: true });
  if (!await main.isVisible() || (await notFound.isVisible()) !== is404) {
    throw new Error(`Cannot audit ${url.href}: expected the gallery ${is404 ? '404' : 'page'} content`);
  }
}

try {
  await verifySteelTrail(browser, root, TAGS);
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ colorScheme, reducedMotion: 'reduce' });
    const page = await context.newPage();
    for (const path of pages) {
      await openPage(page, path);
      if (colorScheme === 'light' && /^trails\/[^/]+\/$/.test(path)) {
        await assertTrailStops(page);
      }
      await audit(page, `${colorScheme} /${path}`);
    }
    for (const [width, state] of [[390, 'dialog'], [1280, 'disclosure']]) {
      await page.setViewportSize({ width, height: 844 });
      await openPage(page, '');
      const filters = page.getByRole('button', { name: 'More filters', exact: true });
      await filters.click({ timeout: 5000 });
      await page.locator('#filter-options').waitFor({ timeout: 5000 });
      await audit(page, `${colorScheme} / with Filters ${state} open`);
      filterStates++;
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`axe: ${pages.length} page(s) × 2 colour schemes, ${filterStates} open filter states, ${violations} violation(s).`);
process.exit(violations ? 1 : 0);
