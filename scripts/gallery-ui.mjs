#!/usr/bin/env node
// Run against the built site: node scripts/gallery-ui.mjs [http://localhost:4321/cml-gallery/]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { chromium } from 'playwright';

const root = new URL(process.argv[2] ?? 'http://localhost:4321/cml-gallery/');
const response = await fetch(new URL('projects.json', root));
assert.ok(response.ok, `Could not read published projects (${response.status})`);
const projects = await response.json();
const first = projects[0];
const second = projects[1];
const r9lab = projects.find(({ id }) => id === 'r9lab');
assert.ok(first && second && r9lab?.links.demo && r9lab.doi, 'Expected gallery records and a project with a demo and DOI');

const viewport = { width: 390, height: 844 };
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });
after(() => browser.close());

function projectPath(project) {
  return new URL(project.url).pathname;
}

function projectLink(page, project) {
  return page.getByRole('main').locator(`h2 a[href^="${projectPath(project)}"]`);
}

function search(page) {
  return page.getByRole('searchbox', { name: 'Search projects' });
}

async function openPage(t, options = {}) {
  const page = await browser.newPage({ viewport, ...options });
  page.setDefaultTimeout(5000);
  t.after(() => page.close());
  return page;
}

async function openIndex(page, query = '') {
  const url = new URL(root);
  url.search = query;
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
}

async function assertNoOverflow(page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return { scrollWidth, clientWidth };
  });
  assert.ok(scrollWidth <= clientWidth, `Page is ${scrollWidth - clientWidth}px wider than the viewport`);
}

async function assertFullyShown(locator, label) {
  const bounds = await locator.boundingBox();
  assert.ok(bounds && bounds.y >= 0 && bounds.y + bounds.height <= viewport.height, `${label} must fit in the initial viewport`);
  const bottom = await locator.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().bottom;
  });
  assert.ok(bottom <= bounds.y + bounds.height + 1, `${label} is clipped`);
}

test('the Gallery mark and tab icon share the same local asset without JavaScript', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false, viewport: { width: 320, height: 680 } });
  await openIndex(page);
  const icon = page.locator('link[rel="icon"]');
  const favicon = new URL('favicon.svg', root);
  assert.equal(await icon.getAttribute('href'), favicon.pathname);
  assert.equal(await icon.getAttribute('sizes'), 'any');
  assert.match((await page.request.get(favicon.href)).headers()['content-type'], /^image\/svg\+xml/);

  await projectLink(page, first).click();
  const header = page.getByRole('banner');
  const home = header.getByRole('link', { name: 'CML Project Gallery', exact: true });
  const image = home.locator('img');
  assert.equal(await image.getAttribute('src'), favicon.pathname);
  assert.equal(await image.getAttribute('alt'), '');
  assert.ok(await image.evaluate(async (img) => {
    await img.decode();
    return img.naturalWidth > 0;
  }));
  assert.ok(await header.getByText('Prototype. Not an official CML site.', { exact: true }).isVisible());
  await assertNoOverflow(page);
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal(await image.isVisible(), false);
  assert.ok((await home.evaluate((link) => getComputedStyle(link, '::before').maskImage)).includes(favicon.pathname));
  await home.click();
  assert.equal(new URL(page.url()).pathname, root.pathname);
});

test('phone use keeps standalone controls large and separated', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page);
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  const targets = [
    page.getByRole('banner').getByRole('link', { name: 'CML Project Gallery', exact: true }),
    page.getByRole('button', { name: /^Theme:/ }),
    search(page),
    filters,
    page.getByRole('link', { name: 'See the methods map', exact: true }),
  ];
  for (const target of targets) {
    const rect = await target.boundingBox();
    assert.ok(rect && rect.height >= 44 && rect.width >= 44, `Small touch target: ${target}`);
  }
  const input = await search(page).boundingBox();
  const button = await filters.boundingBox();
  assert.ok(input && button && button.x - input.x - input.width >= 8, 'Search and Filters need an 8 px gap');
});

test('390px index shows the complete first summary and second title without scrolling', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  await assertNoOverflow(page);
  const summary = page.getByRole('main').getByText(first.summary, { exact: true });
  assert.equal(await summary.count(), 1, 'The first project has a visible summary');
  await assertFullyShown(summary, 'First project summary');
  await assertFullyShown(projectLink(page, second), 'Second project title');
});

test('search is shareable and Back to results restores the filtered index', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  await search(page).fill(first.name);
  await page.waitForURL((url) => url.searchParams.get('q') === first.name);
  await projectLink(page, second).waitFor({ state: 'hidden' });
  await page.reload();
  assert.equal(await search(page).inputValue(), first.name);
  await projectLink(page, second).waitFor({ state: 'hidden' });
  await projectLink(page, first).click();
  await page.waitForURL((url) => url.pathname === projectPath(first));
  const back = page.getByRole('link', { name: /back to results/i });
  assert.ok(await back.isVisible(), 'The detail page has a visible Back to results link');
  await back.click();
  await page.waitForURL((url) => url.pathname === root.pathname && url.searchParams.get('q') === first.name);
  assert.equal(await search(page).inputValue(), first.name);
  assert.ok(await projectLink(page, first).isVisible());
  await projectLink(page, second).waitFor({ state: 'hidden' });
});

test('mobile filters preserve the filtered result and reset paths', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const term = r9lab.summary;
  await search(page).fill(term);
  const filters = page.getByRole('button', { name: 'Filters', exact: true });
  const type = page.getByRole('combobox', { name: 'Project type', exact: true });
  await filters.click();
  await type.selectOption({ label: 'Software' });
  await page.waitForURL((url) => url.searchParams.get('type') === 'software');
  await page.getByRole('button', { name: 'Close filters', exact: true }).click();
  await projectLink(page, r9lab).click();
  await page.getByRole('link', { name: /back to results/i }).click();
  await page.waitForURL((url) => url.pathname === root.pathname &&
    url.searchParams.get('q') === term && url.searchParams.get('type') === 'software');
  if (!(await type.isVisible())) await filters.click();
  assert.equal(await type.inputValue(), 'software');
  await page.getByRole('button', { name: 'Close filters', exact: true }).click();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.get('type'), null);
  assert.equal(await search(page).inputValue(), term, 'Clearing facets preserves the search');
  assert.ok(await filters.evaluate((element) => element === document.activeElement));

  await filters.click();
  await type.selectOption('software');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  assert.equal(await search(page).inputValue(), '');
  assert.equal(new URL(page.url()).searchParams.get('type'), 'software', 'Clearing the search preserves facets');
});

test('keyboard reset from zero results restores records and a useful focus target', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?q=unmatched-test-query-9595');
  await projectLink(page, first).waitFor({ state: 'hidden' });
  const reset = page.getByRole('button', { name: 'Clear search', exact: true });
  assert.ok(await reset.isVisible(), 'The reset button is visible from the zero-result state');
  assert.ok(await page.getByText('Try a shorter topic, such as recycling, or search for a project by name.').isVisible());
  assert.equal(await page.locator('#proposal-note').isVisible(), false);
  assert.equal(await page.getByRole('main').getByRole('link', { name: 'Contribute a project', exact: true }).count(), 1);
  assert.ok(await reset.evaluate((button) => button.tabIndex >= 0), 'The reset button is tabbable');
  await reset.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => !url.searchParams.has('q'));
  assert.equal(await search(page).inputValue(), '');
  assert.ok(await projectLink(page, first).isVisible());
  const focusIsUseful = await page.evaluate(() => {
    const focused = document.activeElement;
    return focused?.matches('input[type="search"], [role="searchbox"]') ||
      focused?.matches('#project-index-title');
  });
  assert.ok(focusIsUseful, 'Focus should land on Search or the results heading');
});

test('a long unlisted topic is explained without widening mobile Filters', async (t) => {
  const page = await openPage(t);
  const topic = 'a'.repeat(90);
  await openIndex(page, `?tags=${topic}`);
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  const legacy = page.getByRole('checkbox', { name: `${topic} (no projects)`, exact: true });
  assert.ok(await legacy.isChecked(), 'The unlisted topic stays selected with a visible explanation');
  assert.equal(new URL(page.url()).searchParams.get('tags'), topic);
  await assertNoOverflow(page);
});

test('the no-JavaScript index keeps every published project visible', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await openIndex(page, '?q=unmatched-test-query-9595');
  assert.equal(await search(page).count(), 0, 'No inert search box is exposed');
  const contribute = page.getByRole('main').getByRole('link', { name: 'Contribute a project', exact: true });
  assert.equal(await contribute.count(), 1, 'The contribution guide is linked from the catalogue');
  assert.match(await contribute.getAttribute('href'), /\/CONTRIBUTING\.md$/);
  await assertFullyShown(contribute, 'Contribution link');
  for (const project of projects) {
    assert.ok(await projectLink(page, project).isVisible(), `${project.name} is missing from the no-JavaScript index`);
  }
  await assertNoOverflow(page);
});

test('mobile detail puts the primary action above the DOI without horizontal scrolling', async (t) => {
  const page = await openPage(t);
  await page.goto(new URL(projectPath(r9lab), root).href);
  const primary = page.getByRole('main').locator(`a[href="${r9lab.links.demo}"]`).first();
  const doi = page.getByRole('main').locator(`a[href="https://doi.org/${r9lab.doi}"]`).first();
  assert.ok(await primary.isVisible(), 'The project demo is visible');
  assert.ok(await doi.isVisible(), 'The project DOI remains available');
  assert.ok((await primary.boundingBox()).y < (await doi.boundingBox()).y, 'The demo goes above ancillary metadata');
  await assertNoOverflow(page);
});

test('research figures and their source links work without JavaScript', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await openIndex(page);
  assert.equal(await page.getByText('Inside a laptop', { exact: true }).isVisible(), false);

  await page.setViewportSize({ width: 1280, height: 800 });
  assert.ok(await page.getByText('Inside a laptop', { exact: true }).isVisible());
  const thirdSummary = await page.getByText(projects[2].summary, { exact: true }).boundingBox();
  assert.ok(thirdSummary && thirdSummary.y + thirdSummary.height <= 800, 'The figure keeps three summaries above the desktop fold');

  await page.setViewportSize(viewport);
  await projectLink(page, r9lab).click();
  assert.ok(await page.getByText('Cooling fan', { exact: true }).isVisible());
  assert.equal(await page.getByRole('link', { name: /see r9lab teardown/i }).getAttribute('href'),
    'https://app.r9lab.io/products/464');
  await page.getByRole('link', { name: /see how r9cam captures/i }).click();
  assert.equal(new URL(page.url()).pathname, new URL('projects/r9cam/', root).pathname);

  await page.goto(new URL('projects/ramascene/', root).href);
  assert.ok(await page.getByRole('heading', { name: 'What changes when an industry changes?' }).isVisible());
  assert.ok(await page.getByText('Three regions from a published RaMa-Scene scenario, not a forecast.', { exact: false }).isVisible());
  assert.equal(await page.getByRole('link', { name: /Donati et al/ }).getAttribute('href'),
    'https://doi.org/10.1111/jiec.13046');
  await assertNoOverflow(page);
});

test('the Filters panel settles without moving its trigger and respects reduced motion', async (t) => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await openPage(t, { reducedMotion });
    await openIndex(page);
    const trigger = page.getByRole('button', { name: 'Filters', exact: true });
    const panel = page.getByRole('dialog', { name: 'Filter projects' });
    const before = await trigger.boundingBox();
    await trigger.click();
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await trigger.boundingBox(), before);
    const duration = await panel.evaluate((element) => getComputedStyle(element).getPropertyValue('--show-duration'));
    const milliseconds = parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000);
    assert.equal(milliseconds, reducedMotion === 'reduce' ? 0 : 120);
    await trigger.click();
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
    await panel.waitFor({ state: 'hidden' });
  }
});

test('scenario selection explains one region without hiding the comparison', async (t) => {
  const page = await openPage(t);
  const route = new URL('projects/ramascene/', root);
  await page.goto(route.href);
  const picker = page.getByLabel('Explore a region');
  const comparison = page.locator('.comparison');
  assert.ok(await picker.isVisible());
  await picker.focus();
  await picker.press('End');
  assert.equal(await picker.inputValue(), 'United States');
  assert.match(await page.getByRole('status').innerText(), /United States.*0\.01% higher/);
  assert.match(await comparison.locator('[data-selected]').innerText(), /United States/);
  assert.equal(await comparison.getByRole('listitem').count(), 3);
  assert.ok(await page.getByRole('link', { name: /Donati et al/ }).isVisible());
  await picker.press('Home');
  assert.equal(await picker.inputValue(), '');
  assert.equal(await comparison.locator('[data-selected]').count(), 0);
  assert.match(await page.getByRole('status').innerText(), /Two regions show a small decrease/);

  const fallback = await openPage(t, { javaScriptEnabled: false });
  await fallback.goto(route.href);
  assert.equal(await fallback.getByLabel('Explore a region').isVisible(), false);
  assert.equal(await fallback.locator('.comparison').getByRole('listitem').count(), 3);
});

test('proposed listings keep their status in the index and on the detail page', async (t) => {
  const proposal = projects.find(({ status }) => status === 'proposal');
  if (!proposal) return t.skip('No proposed entries in the current collection');

  const page = await openPage(t, { javaScriptEnabled: false });
  await openIndex(page);
  const title = page.getByRole('link', { name: proposal.name, exact: true });
  const row = page.getByRole('listitem').filter({ has: title });
  assert.ok(await row.getByText('Proposed listing', { exact: true }).isVisible());
  await title.click();
  assert.ok(await page.getByText('Proposed listing for the official gallery.', { exact: true }).isVisible());
});

test('one compact title explains the catalogue and leaves room for results', async (t) => {
  for (const width of [320, 390, 768, 1024, 1280]) {
    const page = await openPage(t, { viewport: { width, height: 800 } });
    await openIndex(page);
    const heading = page.getByRole('heading', { level: 1, name: 'Research tools and data', exact: true });
    assert.equal(await heading.count(), 1);
    assert.equal(await page.getByRole('heading', { name: 'Projects', exact: true }).count(), 0);
    const countLines = (locator) => locator.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return new Set([...range.getClientRects()].filter((rect) => rect.width > 0).map((rect) => Math.round(rect.top))).size;
    });
    const headingLines = await countLines(heading);
    const description = page.locator('.intro-description');
    const introLines = await countLines(description);
    assert.match(await description.textContent(), /University’s Institute/);
    assert.ok(headingLines <= 2, `Catalogue heading occupied ${headingLines} lines at ${width}px`);
    if (width >= 1024) assert.equal(introLines, 1, `Desktop introduction wraps at ${width}px`);
    assert.ok(introLines <= 2, `Introduction occupied ${introLines} lines at ${width}px`);
    assert.equal(await page.getByRole('link', { name: 'Institute of Environmental Sciences (CML)' }).getAttribute('href'),
      'https://www.universiteitleiden.nl/en/science/environmental-sciences');
    const firstProject = await projectLink(page, first).boundingBox();
    assert.ok(firstProject && firstProject.y <= 280, `First project starts at ${firstProject?.y}px at ${width}px`);
    await assertNoOverflow(page);
  }
});

test('opening Filters overlays the results without moving them at any tested width', async (t) => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const page = await openPage(t, { viewport, reducedMotion: 'reduce' });
    await openIndex(page, '?tags=circular-economy');
    const trigger = page.getByRole('button', { name: 'Filters', exact: true });
    const panel = page.getByRole('dialog', { name: 'Filter projects' });
    const first = projectLink(page, r9lab);
    const before = await first.boundingBox();
    assert.equal(await panel.isVisible(), false);
    await trigger.click();
    assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await first.boundingBox(), before, 'Opening Filters must not shift the results');
    assert.equal(await page.evaluate(() => scrollY), 0);
    await panel.waitFor();
    const sheet = page.locator('.filter-sheet');
    await sheet.waitFor();
    const rect = await sheet.boundingBox();
    assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= viewport.width && rect.y >= 0
      && rect.y + rect.height <= viewport.height, 'The overlay fits short and wide viewports');
    assert.ok(await page.getByRole('combobox', { name: 'Project type' }).isVisible());
    assert.ok(await page.getByRole('combobox', { name: 'Department' }).isVisible());
    assert.ok(await page.getByRole('searchbox', { name: 'Find a topic' }).isVisible());
    assert.ok(await page.getByRole('checkbox', { name: 'circular economy', exact: true }).isChecked());
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    assert.ok(await trigger.evaluate((button) => button === document.activeElement));
    await assertNoOverflow(page);
  }
});

test('clicking outside dismisses Filters without changing the selections', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?tags=circular-economy');
  const trigger = page.getByRole('button', { name: 'Filters', exact: true });
  const panel = page.getByRole('dialog', { name: 'Filter projects' });
  await trigger.click();
  await search(page).click();
  await panel.waitFor({ state: 'hidden' });
  assert.ok(await search(page).evaluate((input) => input === document.activeElement));
  assert.equal(new URL(page.url()).searchParams.get('tags'), 'circular-economy');
});

test('one theme button cycles all three modes and persists an override', async (t) => {
  const page = await openPage(t, { colorScheme: 'dark' });
  await openIndex(page);
  const theme = page.getByRole('button', { name: /^Theme:/ });
  const canvas = () => page.locator('body').evaluate((body) => getComputedStyle(body).backgroundColor);
  const dark = await canvas();
  assert.equal(await theme.getAttribute('aria-label'), 'Theme: System. Switch to Light.');
  assert.ok(await theme.locator('[data-icon="system"]').isVisible());
  await theme.focus();
  assert.ok(await theme.evaluate((element) => element.matches(':focus-visible')));
  await theme.press('Enter');
  const light = await canvas();
  assert.notEqual(light, dark);
  assert.equal(await theme.getAttribute('aria-label'), 'Theme: Light. Switch to Dark.');
  assert.ok(await theme.locator('[data-icon="light"]').isVisible());
  assert.equal(await page.evaluate(() => localStorage.getItem('cml-gallery-theme')), 'light');
  await projectLink(page, first).click();
  await page.waitForURL((url) => url.pathname === projectPath(first));
  assert.equal(await theme.getAttribute('data-preference'), 'light');
  assert.equal(await canvas(), light);

  await theme.click();
  assert.ok(await theme.locator('[data-icon="dark"]').isVisible());
  assert.equal(await theme.getAttribute('aria-label'), 'Theme: Dark. Switch to System.');
  assert.equal(await canvas(), dark);
  await theme.click();
  assert.equal(await theme.getAttribute('data-preference'), 'system');
  assert.equal(await page.evaluate(() => localStorage.getItem('cml-gallery-theme')), null);
  await page.emulateMedia({ colorScheme: 'light' });
  assert.equal(await canvas(), light);

  const fallback = await openPage(t, { javaScriptEnabled: false, colorScheme: 'dark' });
  await openIndex(fallback);
  assert.equal(await fallback.getByRole('button', { name: /^Theme:/ }).count(), 0);
  assert.equal(await fallback.locator('body').evaluate((body) => getComputedStyle(body).backgroundColor), dark);
});

test('both palettes meet contrast targets for text, controls and focused states', async (t) => {
  for (const colorScheme of ['light', 'dark']) {
    const page = await openPage(t, { colorScheme });
    await openIndex(page);
    const pairs = [
      ['ink', 'paper', 4.5], ['secondary', 'paper', 4.5], ['secondary', 'field', 4.5],
      ['accent', 'paper', 4.5], ['accent', 'field', 4.5], ['accent', 'research-paper', 4.5],
      ['on-accent', 'accent', 4.5], ['on-accent', 'accent-hover', 4.5],
      ['selection-ink', 'selection', 4.5], ['selection-edge', 'selection', 3],
      ['control', 'field', 3], ['control', 'paper', 3],
    ];
    const ratios = await page.evaluate((pairs) => {
      const probe = document.body.appendChild(document.createElement('span'));
      const ctx = document.createElement('canvas').getContext('2d');
      function luminance(token) {
        probe.style.color = `var(--${token})`;
        ctx.fillStyle = getComputedStyle(probe).color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data).slice(0, 3).map((value) => {
          const s = value / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      const result = pairs.map(([foreground, background]) => {
        const a = luminance(foreground) + 0.05;
        const b = luminance(background) + 0.05;
        return Math.max(a, b) / Math.min(a, b);
      });
      probe.remove();
      return result;
    }, pairs);
    for (const [i, [foreground, background, minimum]] of pairs.entries()) {
      assert.ok(ratios[i] >= minimum,
        `${colorScheme}: ${foreground} on ${background} is ${ratios[i].toFixed(2)}, needs ${minimum}`);
    }
  }
});

test('project resources link the gallery records and keep the original R9lab citation', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await page.goto(new URL('projects/r9lab/', root).href);
  const related = page.getByRole('region', { name: 'Related projects' });
  const resources = page.getByRole('region', { name: 'Resources' });
  assert.ok(await related.getByRole('link', { name: 'r9cam', exact: true }).isVisible());
  assert.equal(await resources.getByRole('link', { name: 'R9lab vocabulary' }).getAttribute('href'),
    'https://github.com/simonvanlierde/r9lab-vocabulary');
  assert.ok(await page.getByRole('link', { name: r9lab.doi, exact: true }).isVisible());

  await page.goto(new URL('projects/ramascene/', root).href);
  await related.getByRole('link', { name: 'RaMa-Scene Explorer' }).click();
  assert.equal(new URL(page.url()).pathname, new URL('projects/ramascene-explorer/', root).pathname);
  assert.ok(await related.getByRole('link', { name: 'RaMa-Scene', exact: true }).isVisible());
  assert.ok(await resources.getByRole('link', { name: 'Scenario definitions' }).isVisible());
  assert.ok(await page.getByRole('link', { name: '10.5281/zenodo.23461260', exact: true }).isVisible());
});

test('reviewed logos and share images are served locally with the gallery fallback elsewhere', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await openIndex(page);
  const localShare = () => page.locator('meta[property="og:image"]').getAttribute('content');
  const fallback = new URL(await localShare());
  assert.equal(fallback.pathname, new URL('og.png', root).pathname);
  const cover = await page.request.get(new URL(fallback.pathname + fallback.search, root).href);
  assert.equal(cover.headers()['content-type'], 'image/png');
  const coverBytes = await cover.body();
  assert.equal(createHash('sha256').update(coverBytes).digest('hex').slice(0, 8), fallback.searchParams.get('v'));
  assert.equal(coverBytes.readUInt32BE(16), 1200);
  assert.equal(coverBytes.readUInt32BE(20), 630);
  assert.match(await page.locator('meta[property="og:image:alt"]').getAttribute('content'), /Prototype/);


  for (const id of ['r9lab', 'ramascene-explorer', 'ai4ie-resource-hub']) {
    const project = projects.find((entry) => entry.id === id);
    const icon = projectLink(page, project).locator('img');
    assert.equal(await icon.getAttribute('src'), new URL(`project-media/${id}/icon.svg`, root).pathname);
    assert.equal(await icon.getAttribute('alt'), '');
    assert.ok(await icon.evaluate((image) => image.complete && image.naturalWidth > 0));
    await projectLink(page, project).click();
    const card = new URL(await localShare());
    assert.equal(card.origin, new URL(project.url).origin);
    assert.equal(card.pathname, new URL(`project-media/${id}/preview.png`, root).pathname);
    assert.ok(card.searchParams.has('v'));
    assert.equal(await page.locator('meta[property="og:image:width"]').getAttribute('content'), '1200');
    assert.equal(await page.locator('meta[property="og:image:height"]').getAttribute('content'), '630');
    assert.notEqual(await page.locator('meta[property="og:image:alt"]').getAttribute('content'), '');
    const imageResponse = await page.request.get(new URL(card.pathname, root).href);
    assert.equal(imageResponse.headers()['content-type'], 'image/png');
    const previewLabel = id === 'ai4ie-resource-hub' ? 'Open the full-size diagram on AI4IE' : 'Preview from the project site';
    const visiblePreview = page.getByRole('link', { name: previewLabel });
    const showPreview = id !== 'r9lab';
    assert.equal(await visiblePreview.isVisible(), showPreview);
    assert.equal(await page.getByRole('link', { name: 'See a preview' }).count(), Number(showPreview));
    if (showPreview) {
      await page.getByRole('link', { name: 'See a preview' }).click();
      assert.equal(new URL(page.url()).hash, '#project-preview');
      assert.ok(await page.locator('#project-preview img').evaluate(async (img) => {
        await img.decode();
        return img.naturalWidth === 1200;
      }));
    }

    await openIndex(page);
  }

  const activity = projects.find(({ id }) => id === 'activity-browser');
  const activityIcon = new URL('project-media/activity-browser/icon.png', root).pathname;
  const activityTitle = projectLink(page, activity);
  const mark = activityTitle.locator('img');
  assert.equal(await mark.getAttribute('src'), activityIcon);
  assert.equal(await mark.getAttribute('alt'), '');
  assert.ok(await mark.evaluate(async (img) => {
    await img.decode();
    return img.naturalWidth === 64 && img.naturalHeight === 64;
  }));
  await activityTitle.click();
  assert.equal(await page.locator('.detail-title img').getAttribute('src'), activityIcon);
  assert.equal(await localShare(), fallback.href);
});

test('search ranks names first, restores browse order and preserves correct keyboard navigation', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const links = page.locator('#project-register > li:not([hidden]) h2 a');
  const browseOrder = await links.allTextContents();
  const explorer = projects.find(({ id }) => id === 'ramascene-explorer');
  await search(page).fill('ramascene explorer');
  assert.equal(await links.first().getAttribute('href'), `${projectPath(explorer)}?q=ramascene+explorer`);
  await search(page).press('Enter');
  assert.ok(await links.first().evaluate((element) => element === document.activeElement), 'Enter focuses the ranked first result');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  assert.deepEqual(await links.allTextContents(), browseOrder);
  assert.ok(await page.locator('#proposal-note').isVisible());
});

test('the record header surfaces data and resources before the full article', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  for (const project of projects.filter(({ type, doi }) => type === 'data' && doi)) {
    await page.goto(new URL(projectPath(project), root).href);
    const header = page.getByRole('navigation', { name: 'Project links' });
    const dataAction = header.getByRole('link').first();
    assert.equal(await dataAction.innerText(), 'View dataset record');
    assert.equal(await dataAction.getAttribute('href'), `https://doi.org/${project.doi}`);
    assert.ok(await dataAction.isVisible());
    assert.ok(await page.getByText('See the dataset record for citation details and reuse terms.', { exact: true }).isVisible());
  }
  await page.goto(new URL(projectPath(r9lab), root).href);
  const actions = page.getByRole('navigation', { name: 'Project links' });
  assert.equal(await actions.getByRole('link').first().getAttribute('href'), r9lab.links.demo);
  for (const [label, target] of [
    ['Project DOI', 'project-citation'], ['Related projects', 'related-projects'], ['Resources', 'project-resources'],
  ]) {
    await actions.getByRole('link', { name: label, exact: true }).click();
    assert.equal(new URL(page.url()).hash, '#' + target);
    assert.ok(await page.locator('#' + target).isVisible());
  }
});

test('reviewed project citations download without JavaScript', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  const citations = JSON.parse(await readFile(new URL('../src/data/project-citations.json', import.meta.url), 'utf8'));
  for (const project of projects) {
    await page.goto(new URL(projectPath(project), root).href);
    const link = page.getByRole('link', { name: 'Download citation (CSL JSON)', exact: true });
    const snapshot = citations[project.id];
    if (!snapshot) {
      assert.equal(await link.count(), 0, project.id);
      continue;
    }
    const href = await link.getAttribute('href');
    assert.ok(href?.startsWith(new URL('citations/', root).pathname));
    const response = await page.request.get(new URL(href, root).href);
    assert.ok(response.ok(), project.id);
    assert.deepEqual(await response.json(), [snapshot.citation]);
  }
});

test('short research queries find their records without guessing at unrelated requests', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const links = page.locator('#project-register > li:not([hidden]) h2 a');
  for (const [q, id] of [
    ['product repair', 'r9lab'], ['pesticides', 'pesticide-atlas'],
    ['DPP', 'data-model-for-digital-product-passports'], ['machine learning', 'ai4ie-resource-hub'],
    ['steel recycling', 'ramascene'], ['recycled steel', 'ramascene'],
  ]) {
    await search(page).fill(q);
    const expected = new URL(`projects/${id}/`, root).pathname;
    assert.equal(new URL(await links.first().getAttribute('href'), root).pathname, expected);
  }
  await search(page).fill('grade student exams with machine learning');
  assert.equal(await links.count(), 0);
});

test('AI4IE’s methods map is discoverable in filtered results and preserves the search', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?q=AI4IE&type=other&ref=example');
  const peek = page.getByRole('link', { name: 'See the methods map', exact: true });
  assert.equal(await peek.getAttribute('href'), new URL('projects/ai4ie-resource-hub/', root).pathname + '?q=AI4IE&type=other#project-preview');
  await peek.click();
  assert.equal(new URL(page.url()).hash, '#project-preview');
  assert.ok(await page.locator('#project-preview').isVisible());
  await page.getByRole('link', { name: 'Back to results', exact: true }).click();
  assert.equal(await search(page).inputValue(), 'AI4IE');
  assert.equal(new URL(page.url()).searchParams.get('type'), 'other');
});

test('zero results offers a direct route back to the full catalogue', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page, '?q=unmatched-test-query-9595&type=software&ref=example');
  const reset = page.getByRole('button', { name: 'Show all projects', exact: true });
  await reset.click();
  assert.equal(await search(page).inputValue(), '');
  assert.equal(new URL(page.url()).search, '?ref=example');
  assert.ok(await projectLink(page, first).isVisible());
  assert.ok(await page.locator('#project-index-title').evaluate((heading) => heading === document.activeElement));
});

test('related project links carry the filters back to the original search', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?q=RaMa-Scene&ref=example');
  await page.getByRole('link', { name: 'RaMa-Scene', exact: true }).click();
  await page.getByRole('region', { name: 'Related projects' })
    .getByRole('link', { name: 'RaMa-Scene Explorer', exact: true }).click();
  assert.equal(new URL(page.url()).search, '?q=RaMa-Scene');
  await page.getByRole('link', { name: 'Back to results', exact: true }).click();
  assert.equal(await search(page).inputValue(), 'RaMa-Scene');
});

test('Gallery filters use locally bundled Web Awesome controls and apply every facet', async (t) => {
  const page = await openPage(t, { colorScheme: 'dark' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const external = [];
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === root.origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await openIndex(page);
  await page.getByRole('button', { name: 'Filters', exact: true }).press('Enter');
  const panel = page.getByRole('dialog', { name: 'Filter projects' });
  await panel.waitFor();
  assert.ok(await page.evaluate(() => typeof document.querySelector('wa-popover')?.show === 'function' &&
    typeof document.querySelector('wa-checkbox')?.checked === 'boolean'),
    'The filter overlay and topic checkboxes are upgraded Web Awesome elements');
  await page.getByRole('combobox', { name: 'Project type' }).selectOption('software');
  await page.getByRole('combobox', { name: 'Department' }).selectOption('Industrial Ecology');
  await page.getByRole('checkbox', { name: 'circular economy', exact: true }).press('Space');
  const query = new URL(page.url()).searchParams;
  assert.equal(query.get('type'), 'software');
  assert.equal(query.get('dept'), 'Industrial Ecology');
  assert.equal(query.get('tags'), 'circular-economy');
  assert.ok(await projectLink(page, r9lab).isVisible());
  assert.deepEqual(errors, []);
  assert.deepEqual(external, [], 'The filter UI does not fetch assets from a CDN');
});

test('topic search is local to the picker and a checkbox applies immediately', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page);
  const trigger = page.getByRole('button', { name: 'Filters', exact: true });
  await trigger.click();
  const topicSearch = page.getByRole('searchbox', { name: 'Find a topic' });
  assert.ok(await page.getByRole('button', { name: 'Close filters' }).evaluate((close) => close === document.activeElement));
  await topicSearch.fill('CIRCULAR-econ');
  assert.equal(new URL(page.url()).search, '');
  assert.equal(await page.getByRole('checkbox', { name: 'artificial intelligence' }).count(), 0);
  assert.equal(await page.locator('#topic-search-status').textContent(), '1 matching topic');
  await topicSearch.press('Enter');
  const topic = page.getByRole('checkbox', { name: 'circular economy', exact: true });
  assert.equal(await topic.evaluate((checkbox) => checkbox === checkbox.getRootNode().activeElement), true);
  await topic.press('Space');
  assert.ok(await topic.isChecked());
  assert.equal(new URL(page.url()).searchParams.get('tags'), 'circular-economy');
  assert.ok(await page.getByRole('button', { name: 'Remove topic: circular economy', exact: true }).isVisible());

  await topicSearch.fill('no-such-topic');
  assert.ok(await page.getByText('No topics match. Try another word.').isVisible());
  assert.ok(await projectLink(page, r9lab).isVisible());
  await topicSearch.press('Escape');
  await topicSearch.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate((button) => button === document.activeElement));
  assert.equal(new URL(page.url()).searchParams.get('tags'), 'circular-economy');
});

test('the mobile overlay has an explicit close action and no apply step', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 568 } });
  await openIndex(page, '?q=unmatched-test-query-9595');
  const trigger = page.getByRole('button', { name: 'Filters', exact: true });
  await trigger.click();
  const panel = page.getByRole('dialog', { name: 'Filter projects' });
  assert.equal(await page.getByRole('button', { name: 'Show results', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Close filters' }).click();
  await panel.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate((element) => element === document.activeElement));
  await assertNoOverflow(page);
});

test('many active filters stay compact and can be removed individually with the keyboard', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page, '?q=product&type=software&dept=Industrial+Ecology&tags=artificial-intelligence,circular-economy,industrial-ecology,life-cycle-assessment,open-data,research-software');
  const trigger = page.getByRole('button', { name: 'Filters', exact: true });
  assert.equal(await trigger.locator('#filter-count').innerText(), '8');
  await trigger.click();
  const summary = await page.locator('#project-register li:not([hidden]) .project-summary').first().boundingBox();
  assert.ok(summary && summary.y + summary.height < 680, 'Opening the overlay does not push results down');
  await page.getByRole('button', { name: 'Close filters', exact: true }).click();
  const remove = page.getByRole('button', { name: 'Remove project type: Software', exact: true });
  await remove.focus();
  await remove.press('Enter');
  const url = new URL(page.url());
  assert.equal(url.searchParams.get('type'), null);
  assert.equal(await trigger.locator('#filter-count').innerText(), '7');
  assert.equal(url.searchParams.get('q'), 'product');
  assert.equal(url.searchParams.get('dept'), 'Industrial Ecology');
  assert.match(url.searchParams.get('tags'), /circular-economy/);
  const next = page.getByRole('button', { name: 'Remove department: Industrial Ecology', exact: true });
  assert.ok(await next.evaluate((element) => element === document.activeElement));
  await assertNoOverflow(page);
});

test('the register opens the right project from a pasted DOI resolver URL', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  await search(page).fill(`https://doi.org/${r9lab.doi}?ref=example`);
  assert.ok(await projectLink(page, r9lab).isVisible());
  assert.equal(await page.locator('#project-register > li:not([hidden])').count(), 1);
  await search(page).fill('doi: 10.9999/not-in-this-catalogue');
  assert.equal(await page.locator('#result-line').textContent(), 'No matching projects');
});
