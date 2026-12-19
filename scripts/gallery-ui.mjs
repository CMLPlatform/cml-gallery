#!/usr/bin/env node
// Run against the built site: node scripts/gallery-ui.mjs [http://localhost:4321/cml-gallery/]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { chromium, firefox, webkit } from 'playwright';

const root = new URL(process.argv[2] ?? 'http://localhost:4321/cml-gallery/');
const response = await fetch(new URL('projects.json', root));
assert.ok(response.ok, `Could not read published projects (${response.status})`);
const projects = await response.json();
const citations = JSON.parse(await readFile(new URL('../src/data/project-citations.json', import.meta.url), 'utf8'));
const first = projects[0];
const second = projects[1];
const r9lab = projects.find(({ id }) => id === 'r9lab');
const r9labReleaseDoi = citations.r9lab.citation.DOI;
assert.ok(first && second && r9lab?.links.demo && r9lab.doi, 'Expected gallery records and a project with a demo and DOI');

const viewport = { width: 390, height: 844 };
const noScript = new WeakSet();
const engine = { chromium, firefox, webkit }[process.env.GALLERY_BROWSER ?? 'chromium'];
assert.ok(engine, 'Set GALLERY_BROWSER to chromium, firefox, or webkit');
const browser = await engine.launch({ executablePath: process.env.GALLERY_BROWSER_PATH ?? process.env.CHROMIUM_EXECUTABLE_PATH });
after(() => browser.close());

function projectPath(project) {
  return new URL(project.url).pathname;
}

function projectLink(page, project) {
  return page.locator(`#project-register h3 a[href^="${projectPath(project)}"]`);
}

function search(page) {
  return page.getByRole('searchbox', { name: 'Search projects' });
}

async function openPage(t, options = {}) {
  const page = await browser.newPage({ viewport, ...options });
  page.setDefaultTimeout(5000);
  page.setDefaultNavigationTimeout(15000);
  if (options.javaScriptEnabled === false) noScript.add(page);
  t.after(() => page.close());
  return page;
}

async function openIndex(page, query = '') {
  const url = new URL(root);
  url.search = query;
  await page.goto(url.href);
  if (!noScript.has(page)) await page.evaluate(() => document.fonts.ready.then(() => undefined));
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
  assert.ok(await image.evaluate((img) => img.complete && img.naturalWidth > 0));
  assert.ok(await header.getByText('Prototype. Not an official CML site.', { exact: true }).isVisible());
  await assertNoOverflow(page);
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal(await image.isVisible(), false);
  assert.ok((await home.evaluate((link) => getComputedStyle(link, '::before').maskImage)).includes(favicon.pathname));
  await home.click();
  assert.equal(new URL(page.url()).pathname, root.pathname);
});

test('a short phone shows the first catalogue title at default text size', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 568 } });
  await openIndex(page);
  const title = await projectLink(page, first).boundingBox();
  assert.ok(title && title.y >= 0 && title.y + title.height <= 568,
    'The first project title must fit without scrolling past the discovery controls');
});

test('the Gallery record links to the contribution guide from its article', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await page.goto(new URL('projects/cml-gallery/', root).href);
  const main = page.getByRole('main');
  const inline = main.getByRole('link', { name: 'contribution guide on GitHub', exact: true });
  const guide = page.getByRole('contentinfo').getByRole('link', { name: 'Read the contribution guide on GitHub', exact: true });
  assert.equal(await inline.count(), 1);
  assert.equal(await inline.getAttribute('href'), await guide.getAttribute('href'));
  assert.equal(await main.locator('.primary-action').count(), 1);
});

test('phone use keeps standalone controls large and separated', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page);
  const targets = [
    page.getByRole('banner').getByRole('link', { name: 'CML Project Gallery', exact: true }),
    page.getByRole('button', { name: /^Theme:/ }),
    search(page),
    page.getByRole('button', { name: 'More filters', exact: true }),
    page.getByRole('link', { name: 'See the methods map', exact: true }),
  ];
  for (const target of targets) {
    const rect = await target.boundingBox();
    // Firefox reports some 44px boxes as 43.999998 after converting from layout units.
    assert.ok(rect && Math.min(rect.height, rect.width) + 1e-4 >= 44, `Small touch target: ${target} ${JSON.stringify(rect)}`);
  }
  await assertNoOverflow(page);
});

test('the four type choices sit in two rows on a phone and one on desktop', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const buttons = page.locator('#project-types button');
  const rows = () => buttons.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
  const [first, second, third, fourth] = await rows();
  assert.equal(first, second);
  assert.ok(second < third);
  assert.equal(third, fourth);
  await page.setViewportSize({ width: 1440, height: 960 });
  assert.equal(new Set(await rows()).size, 1);
});

test('390px catalogue groups discovery controls above the first project', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  await assertNoOverflow(page);
  const controls = page.locator('.catalogue-controls');
  const filter = controls.getByRole('button', { name: 'More filters', exact: true });
  const query = controls.getByRole('searchbox', { name: 'Search projects' });
  await assertFullyShown(query, 'Search');
  await assertFullyShown(filter, 'More filters');
  const [queryBox, filterBox] = await Promise.all([query.boundingBox(), filter.boundingBox()]);
  assert.equal(queryBox.y, filterBox.y, 'Search and More filters share a row');
  assert.ok(queryBox.x + queryBox.width <= filterBox.x, 'Search and More filters do not overlap');
  await assertFullyShown(projectLink(page, first), 'First project');
  assert.equal(await page.getByText('24 g', { exact: true }).count(), 0, 'Evidence values are on the project record');
  await search(page).fill('materials');
  assert.ok(await projectLink(page, r9lab).isVisible());
});

test('worked examples narrow the existing register and survive a record visit', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 568 } });
  await openIndex(page);
  const workedExamples = page.getByRole('button', { name: 'Worked examples', exact: true });
  const register = page.locator('#project-register');
  const expected = await register.locator('li:has(.record-evidence)').count();
  assert.ok(expected > 0 && expected < projects.length);
  const button = await workedExamples.boundingBox({ timeout: 1500 });
  assert.ok(button && button.y + button.height <= 568, 'Worked examples is visible on a short phone');
  await workedExamples.click();
  await page.waitForURL((url) => url.searchParams.get('examples') === '1');
  assert.equal(await workedExamples.getAttribute('aria-pressed'), 'true');
  assert.ok(Math.abs((await workedExamples.boundingBox()).height - button.height) < 1, 'Selecting the toggle does not wrap its text');
  assert.equal(await page.getByRole('button', { name: 'Remove filter: Worked examples' }).getAttribute('data-unlisted'), null);
  assert.equal(await register.locator('li:not([hidden])').count(), expected);
  await page.getByRole('link', { name: 'See the laptop teardown', exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#teardown');
  await page.getByRole('link', { name: 'Back to results', exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get('examples') === '1' && url.hash === '#project-r9lab');
  assert.equal(await workedExamples.getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => document.activeElement?.closest('#project-r9lab') !== null);
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.equal(await workedExamples.getAttribute('aria-pressed'), 'false');
  assert.equal(new URL(page.url()).searchParams.has('examples'), false);
  assert.equal(await register.locator('li:not([hidden])').count(), projects.length);
});

test('copy results link shares the current filters without unrelated URL details', async (t) => {
  const page = await openPage(t);
  await page.addInitScript(() => {
    history.replaceState = () => { throw new DOMException('Denied', 'SecurityError'); };
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(text) {
        if (document.body.hasAttribute('data-deny-copy')) throw new DOMException('Denied', 'NotAllowedError');
        document.body.dataset.copiedResults = text;
      },
    } });
  });
  await openIndex(page);
  const copy = page.getByRole('button', { name: 'Copy results link', exact: true });
  assert.equal(await copy.count(), 0, 'Unfiltered browse needs no copy control');
  await openIndex(page, '?examples=1&type=software&ref=example');
  await search(page).fill('R9lab');
  await copy.press('Enter', { timeout: 1500 });
  await page.getByText('Results link copied.', { exact: true }).waitFor();
  assert.equal(new URL(page.url()).searchParams.has('q'), false, 'The address bar did not save the rendered query');
  const link = new URL(await page.locator('body').getAttribute('data-copied-results'));
  assert.equal(link.origin, root.origin);
  assert.equal(link.pathname, root.pathname);
  assert.equal(link.hash, '#catalogue-results-title');
  assert.equal(link.searchParams.get('q'), 'R9lab');
  assert.equal(link.searchParams.get('type'), 'software');
  assert.equal(link.searchParams.get('examples'), '1');
  assert.equal(link.searchParams.has('ref'), false);
  assert.ok(await copy.evaluate((button) => button === document.activeElement));

  await page.locator('body').evaluate((body) => body.setAttribute('data-deny-copy', ''));
  await copy.press('Enter');
  await page.getByText(/Could not copy the results link/).waitFor();
  assert.equal(await page.getByRole('link', { name: 'Open the shareable view' }).getAttribute('href'), link.href);
  assert.ok(await copy.evaluate((button) => button === document.activeElement));

  const recipient = await openPage(t);
  await recipient.goto(link.href);
  assert.equal(await search(recipient).inputValue(), 'R9lab');
  assert.equal(await recipient.locator('#project-register li:not([hidden])').count(), 1);
});

test('a filtered catalogue has a shareable view without Clipboard API support', async (t) => {
  const page = await openPage(t);
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await openIndex(page, '?q=steel&utm_source=discard');
  const fallback = page.getByRole('link', { name: 'Open the shareable view' });
  assert.equal(await page.getByRole('button', { name: 'Copy results link' }).count(), 0);
  assert.ok(await fallback.isVisible(), 'A filtered view must be shareable when copy is unavailable');
  const url = new URL(await fallback.getAttribute('href'), root);
  assert.equal(url.search, '?q=steel');
  assert.equal(url.hash, '#catalogue-results-title');
  await search(page).fill('r9cam');
  assert.equal(new URL(await fallback.getAttribute('href'), root).search, '?q=r9cam');
  await search(page).fill('nosuchprojectzz');
  assert.equal(await fallback.count(), 0);
});

async function openWithDeferredClipboard(t, path) {
  const page = await openPage(t);
  await page.addInitScript(() => {
    window.testClipboardWrites = [];
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: () => new Promise((resolve, reject) => {
        window.testClipboardWrites.push({ resolve, reject });
      }),
    } });
  });
  await page.goto(new URL(path, root).href);
  return page;
}

test('clipboard feedback ignores outdated requests', async (t) => {
  for (const [label, path, status, message] of [
    ['Copy results link', '?q=steel', '#copy-results-status', 'Results link copied.'],
    ['Copy citation', 'projects/r9lab/', '[data-copy-status]', 'Citation copied.'],
  ]) {
    await t.test(label, async (t) => {
      const page = await openWithDeferredClipboard(t, path);
      const copy = page.getByRole('button', { name: label, exact: true });
      await copy.press('Enter');
      await copy.press('Enter');
      await page.evaluate(() => window.testClipboardWrites[1].resolve());
      assert.equal(await page.locator(status).textContent(), message);
      await page.evaluate(() => {
        window.testClipboardWrites[0].reject(new DOMException('Denied', 'NotAllowedError'));
      });
      assert.equal(await page.locator(status).textContent(), message);
      assert.equal(await page.getByRole('link', { name: 'Open the shareable view' }).count(), 0);
    });
  }

  await t.test('results change and then return', async (t) => {
    const page = await openWithDeferredClipboard(t, '?q=steel');
    await page.getByRole('button', { name: 'Copy results link', exact: true }).press('Enter');
    await search(page).fill('r9cam');
    await search(page).fill('steel');
    await page.evaluate(() => window.testClipboardWrites[0].resolve());
    assert.equal(await page.locator('#copy-results-status').textContent(), '');
  });
});

test('Dataset and EXIOBASE find the dataset itself without changing its proposal status', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?type=data&tags=exiobase');
  const results = page.locator('#project-register li:not([hidden])');
  assert.equal(await results.count(), 1);
  assert.ok(await results.getByRole('link', { name: 'EXIOBASE 3', exact: true }).isVisible());
  assert.ok(await results.getByText('Gallery listing under review', { exact: true }).isVisible());
});

test('the register can find projects by listed paper DOI and repository URL', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  for (const [query, id] of [
    ['10.1111/jiec.13046', 'ramascene'],
    ['https://doi.org/10.1016/j.simpa.2019.100012', 'activity-browser'],
    ['https://github.com/CMLPlatform/r9lab', 'r9lab'],
    ['https://github.com/CMLPlatform/r9lab.git', 'r9lab'],
  ]) {
    await search(page).fill(query);
    const project = projects.find((entry) => entry.id === id);
    await projectLink(page, project).waitFor({ timeout: 1500 });
    assert.equal(await page.locator('#project-register li:not([hidden])').count(), 1);
  }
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
  assert.equal(new URL(page.url()).hash, `#project-${first.id}`);
  assert.ok(await projectLink(page, first).evaluate((link) => document.activeElement === link), 'Back to results restores the result focus');
});

test('editing a returned search does not share an anchor to a now-hidden result', async (t) => {
  const page = await openPage(t);
  await page.goto(new URL('?q=r9lab#project-r9lab', root).href);
  await search(page).fill('EXIOBASE 3');
  await page.waitForURL((url) => url.hash === '#catalogue-results-title');
  await projectLink(page, r9lab).waitFor({ state: 'hidden' });
});

test('rapid typing updates results immediately and saves only the finished URL', async (t) => {
  const page = await openPage(t);
  await page.addInitScript(() => {
    const replace = history.replaceState.bind(history);
    window.testHistoryWrites = 0;
    history.replaceState = (...args) => {
      window.testHistoryWrites++;
      return replace(...args);
    };
  });
  await openIndex(page);
  await search(page).evaluate((input) => {
    for (const value of ['s', 'st', 'ste', 'stee', 'steel']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
  });
  await page.getByRole('link', { name: 'RaMa-Scene', exact: true }).waitFor();
  assert.equal(await page.locator('#result-line').textContent(), `1 of ${projects.length} projects`);
  await page.waitForURL((url) => url.searchParams.get('q') === 'steel');
  assert.equal(await page.evaluate(() => window.testHistoryWrites), 1);
});

test('same-document Back and Forward restore catalogue state from the URL', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?q=steel');
  await page.keyboard.press('Tab');
  await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
  await page.waitForURL((url) => url.hash === '#main');
  await search(page).fill('r9cam');
  await page.waitForURL((url) => url.searchParams.get('q') === 'r9cam');
  await page.goBack();
  await page.waitForURL((url) => url.searchParams.get('q') === 'steel' && !url.hash);
  await page.waitForFunction(() => document.querySelector('#q').value === 'steel', null, { timeout: 1500 });
  assert.ok(await page.getByRole('link', { name: 'RaMa-Scene', exact: true }).isVisible());
  await page.goForward();
  await page.waitForURL((url) => url.searchParams.get('q') === 'r9cam' && url.hash === '#main');
  await page.waitForFunction(() => document.querySelector('#q').value === 'r9cam', null, { timeout: 1500 });
  assert.equal(await page.locator('#project-register > li:not([hidden]) h3').textContent(), 'r9cam');
});

test('same-document history keeps focus on a surviving filter chip', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?tags=circular-economy');
  const topic = page.getByRole('button', { name: 'Remove topic: circular economy', exact: true });
  const examples = page.getByRole('button', { name: 'Worked examples', exact: true });

  await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
  await page.waitForURL((url) => url.hash === '#main');
  await examples.press('Space');
  await page.waitForURL((url) => url.searchParams.has('examples'));

  await topic.focus();
  await page.goBack();
  await page.waitForURL((url) => !url.searchParams.has('examples') && !url.hash);
  assert.ok(await topic.evaluate((chip) => document.activeElement === chip));

  await page.goForward();
  await page.waitForURL((url) => url.searchParams.has('examples') && url.hash === '#main');
  assert.ok(await topic.evaluate((chip) => document.activeElement === chip));

  await page.getByRole('button', { name: 'Remove filter: Worked examples', exact: true }).focus();
  await page.goBack();
  assert.ok(await topic.evaluate((chip) => document.activeElement === chip), 'Focus moves to the remaining chip');

  await search(page).focus();
  await page.goForward();
  assert.ok(await search(page).evaluate((input) => document.activeElement === input), 'Focus outside the chip list is left alone');
});

test('same-document Back focuses the invoking filter when the last chip disappears', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const examples = page.getByRole('button', { name: 'Worked examples', exact: true });
  const chip = page.getByRole('button', { name: 'Remove filter: Worked examples', exact: true });

  await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
  await page.waitForURL((url) => url.hash === '#main');
  await examples.press('Space');
  await chip.focus();
  await page.goBack();
  await chip.waitFor({ state: 'detached' });
  assert.ok(await examples.evaluate((button) => document.activeElement === button));
});

test('same-document history keeps focus in the catalogue when results move or disappear', async (t) => {
  const page = await openPage(t);
  const skip = page.getByRole('link', { name: 'Skip to content' });
  const result = page.getByRole('link', { name: 'r9cam', exact: true });
  const heading = page.locator('#catalogue-results-title');

  await openIndex(page, '?q=r9cam');
  await skip.press('Enter');
  await page.waitForURL((url) => url.hash === '#main');
  await search(page).fill('');
  await page.waitForURL((url) => !url.searchParams.has('q'));
  await result.focus();
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('#q').value === 'r9cam');
  assert.ok(await result.evaluate((link) => document.activeElement === link), 'Keep focus on the reordered result');

  await openIndex(page, '?q=steel');
  await skip.press('Enter');
  await page.waitForURL((url) => url.hash === '#main');
  await search(page).fill('r9cam');
  await search(page).press('Enter');
  assert.ok(await result.evaluate((link) => document.activeElement === link));
  await page.goBack();
  await page.waitForFunction(() => document.querySelector('#q').value === 'steel');
  assert.ok(await heading.evaluate((element) => document.activeElement === element), 'Focus results when the focused row is hidden');
});

test('same-document history returns focus to filters when the pager disappears', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const trigger = page.getByRole('button', { name: 'More filters', exact: true });
  const pager = page.locator('#page-active-facets');

  await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
  await page.waitForURL((url) => url.hash === '#main');
  await trigger.press('Enter');
  for (const value of ['circular-economy', 'input-output-analysis', 'life-cycle-assessment']) {
    await page.locator(`input[name="tags"][value="${value}"]`).press('Space');
  }
  await page.keyboard.press('Escape');
  await pager.waitFor();
  await pager.focus();
  await page.goBack();
  await pager.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate((button) => document.activeElement === button));
});

test('same-document history keeps focus local when catalogue actions disappear', async (t) => {
  const page = await openPage(t);
  const input = search(page);
  for (const [initial, updated, action, destination] of [
    ['', 'steel', '#clear-search', '#q'],
    ['', 'steel', '#copy-results', '#catalogue-results-title'],
    ['steel', 'zzzz unmatched project', '#reset-catalogue', '#catalogue-results-title'],
  ]) {
    await openIndex(page, initial && `?q=${initial}`);
    await page.getByRole('link', { name: 'Skip to content' }).press('Enter');
    await page.waitForURL((url) => url.hash === '#main');
    await input.fill(updated);
    await page.waitForURL((url) => url.searchParams.get('q') === updated);
    await page.locator(action).waitFor();
    await page.locator(action).focus();
    await page.goBack();
    await page.waitForFunction((term) => document.querySelector('#q').value === term, initial);
    assert.ok(await page.locator(destination).evaluate((element) => document.activeElement === element), action);
  }
});

test('same-label history entries still remove the current topic value', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?tags=old-topic');
  const chip = page.getByRole('button', { name: 'Remove topic: Unlisted: old topic (no projects)', exact: true });

  await page.evaluate(() => history.pushState(null, '', '?tags=old%20topic'));
  await page.goBack();
  await page.waitForURL((url) => url.searchParams.get('tags') === 'old-topic');
  await chip.focus();
  await page.goForward();
  await page.waitForURL((url) => url.searchParams.get('tags') === 'old topic');
  await chip.press('Enter');
  assert.equal(new URL(page.url()).searchParams.has('tags'), false);
});

test('blocked URL updates do not leave the visible catalogue state stale', async (t) => {
  const page = await openPage(t);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.testHistoryAttempts = 0;
    history.replaceState = () => {
      window.testHistoryAttempts++;
      throw new DOMException('History updates blocked', 'SecurityError');
    };
  });
  await openIndex(page, '?q=steel');
  const results = page.locator('#result-line');
  const before = await results.textContent();
  await search(page).fill('zzzz unmatched project');
  await page.locator('#empty').waitFor({ timeout: 1500 });
  assert.equal(await results.textContent(), 'No matching projects');
  assert.notEqual(await results.textContent(), before);
  await search(page).press('Enter');
  assert.ok(await page.evaluate(() => window.testHistoryAttempts) > 0);
  assert.deepEqual(errors, []);
  assert.equal(await results.textContent(), 'No matching projects');
});

test('returning to a filtered-out or escaped result restores useful keyboard focus', async (t) => {
  const page = await openPage(t);
  for (const [query, anchor, focus] of [
    ['steel', 'project-r9lab', '#catalogue-results-title'],
    ['circular', 'project-%72%39lab', '#project-r9lab h3 a'],
  ]) {
    const url = new URL(root);
    url.searchParams.set('q', query);
    await page.goto(url.href + '#' + anchor);
    await page.waitForFunction((selector) => document.activeElement.matches(selector), focus, { timeout: 1500 });
  }
});

test('slow search enhancement preserves catalogue position, including shared filters', async (t) => {
  for (const [searchParams, enlarged] of [
    ['', false], ['?tags=life-cycle-assessment', false], ['?tags=life-cycle-assessment', true],
    ['?examples=1', false], ['?q=R9lab', false],
  ]) {
    const page = await openPage(t, enlarged ? { viewport: { width: 320, height: 680 } } : {});
    let release;
    const paused = new Promise((resolve) => { release = resolve; });
    await page.route(/[/]index[.]astro_astro_type_script[^/]*[.]js$/, async (route) => {
      await paused;
      await route.continue();
    });
    await page.goto(new URL(searchParams || './', root).href, { waitUntil: 'commit' });
    const heading = page.locator('#catalogue-results-title');
    const register = page.locator('#project-register');
    let before;
    let beforeRegister;
    try {
      await heading.waitFor();
      if (enlarged) await page.addStyleTag({ content: ':root { font-size: 200%; }' });
      // Firefox can hold fonts.ready until the paused module has run.
      await heading.evaluate((element) => {
        const font = ({ fontWeight, fontSize, fontFamily }) => `${fontWeight} ${fontSize} ${fontFamily}`;
        return Promise.all([element, document.body].map((node) => document.fonts.load(font(getComputedStyle(node)))));
      });
      assert.equal(await search(page).isVisible(), false);
      before = await heading.boundingBox();
      beforeRegister = await register.boundingBox();
    } finally {
      release();
    }
    await search(page).waitFor();
    const after = await heading.boundingBox();
    assert.ok(Math.abs(before.y - after.y) < 1, `Catalogue moved from ${before.y} to ${after.y} on ${searchParams || 'the bare index'}`);
    if (!enlarged) {
      const afterRegister = await register.boundingBox();
      assert.ok(Math.abs(beforeRegister.y - afterRegister.y) < 1, `The first project moved when search loaded on ${searchParams || 'the bare index'}`);
    }
    if (searchParams.includes('tags=')) assert.ok(await page.getByRole('button', { name: 'Remove topic: life cycle assessment' }).isVisible());
  }
});

test('failed evidence images leave the result and original source available', async (t) => {
  const page = await openPage(t);
  await page.route('**/project-media/ramascene-explorer/preview*', (route) => route.abort());
  await page.goto(new URL('projects/ramascene-explorer/#project-preview', root).href);
  const worked = page.locator('#project-preview');
  assert.ok(await worked.getByText(/49%/).first().isVisible());
  assert.ok(await worked.getByRole('link', { name: 'RaMa-Scene Explorer', exact: true }).isVisible());
  await worked.getByText('Preview unavailable.', { exact: true }).waitFor();
  assert.equal(await worked.locator('img').isVisible(), false);
});

test('ordinary catalogue fragments do not run the result-return focus handler', async (t) => {
  const page = await openPage(t);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(new URL('#project-filters', root).href);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.deepEqual(errors, []);
  assert.ok(await search(page).isVisible());
});

test('returning to a result does not steal focus while an asset finishes loading', async (t) => {
  const page = await openPage(t);
  let release;
  const paused = new Promise((resolve) => { release = resolve; });
  await page.route('**/favicon.svg', async (route) => {
    await paused;
    await route.continue();
  });
  const url = new URL(root);
  url.searchParams.set('q', r9lab.name);
  url.hash = 'project-r9lab';
  try {
    await page.goto(url.href, { waitUntil: 'domcontentloaded' });
    await search(page).focus();
  } finally {
    release();
  }
  await page.waitForLoadState('load');
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await search(page).evaluate((element) => document.activeElement === element));
});

test('quick types and search each reset without dropping the other', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const term = r9lab.summary;
  await search(page).fill(term);
  const type = page.getByRole('button', { name: /^Software(?:\s|$)/ });
  await type.click();
  await page.waitForURL((url) => url.searchParams.get('type') === 'software');
  await projectLink(page, r9lab).click();
  await page.getByRole('link', { name: /back to results/i }).click();
  await page.waitForURL((url) => url.pathname === root.pathname &&
    url.searchParams.get('q') === term && url.searchParams.get('type') === 'software');
  assert.equal(await type.getAttribute('aria-pressed'), 'true');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.get('type'), null);
  assert.equal(await search(page).inputValue(), term, 'Clearing facets preserves the search');
  await type.click();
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
  assert.ok(await page.getByRole('button', { name: 'Show all projects', exact: true }).isVisible());
  assert.equal(await page.getByText('Gallery listing under review', { exact: true }).first().isVisible(), false);
  assert.ok(await reset.evaluate((button) => button.tabIndex >= 0), 'The reset button is tabbable');
  await reset.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL((url) => !url.searchParams.has('q'));
  assert.equal(await search(page).inputValue(), '');
  assert.ok(await projectLink(page, first).isVisible());
  const focusIsUseful = await page.evaluate(() => {
    const focused = document.activeElement;
    return focused?.matches('input[type="search"], [role="searchbox"]') ||
      focused?.matches('#catalogue-results-title');
  });
  assert.ok(focusIsUseful, 'Focus should land on Search or the results heading');
});

test('a long unlisted topic is explained without widening mobile Filters', async (t) => {
  const page = await openPage(t);
  const topic = 'a'.repeat(90);
  await openIndex(page, `?tags=${topic}`);
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const legacy = page.getByRole('checkbox', { name: `${topic} (no projects)`, exact: true });
  assert.ok(await legacy.isChecked(), 'The unlisted topic stays selected with a visible explanation');
  assert.equal(new URL(page.url()).searchParams.get('tags'), topic);
  await assertNoOverflow(page);
});

test('URL-only options go away when the reader removes them', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?dept=Unavailable&tags=nonexistent-topic');
  await page.getByRole('button', { name: /Remove department:.*Unavailable/ }).click();
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  assert.equal(await panel.locator('option[value="Unavailable"]').count(), 0);
  const oldTopic = panel.getByRole('checkbox', { name: /nonexistent topic.*no projects/ });
  assert.ok(await oldTopic.isChecked());
  await oldTopic.focus();
  await oldTopic.press('Space');
  await oldTopic.waitFor({ state: 'detached', timeout: 1500 });
  assert.equal(new URL(page.url()).search, '');
  assert.ok(await panel.getByRole('searchbox', { name: 'Find a topic' }).evaluate((input) => document.activeElement === input));
});

test('history restoring filters keeps focus in the open topic picker', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?tags=no-longer-listed');
  await page.evaluate(() => history.pushState(null, '', '?tags=circular-economy'));
  await page.evaluate(() => history.back());
  await page.waitForURL((url) => url.searchParams.get('tags') === 'no-longer-listed');

  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  const unlisted = panel.getByRole('checkbox', { name: 'no longer listed (no projects)' });
  await unlisted.focus();
  await page.evaluate(() => history.forward());
  await unlisted.waitFor({ state: 'detached' });
  assert.ok(await panel.getByRole('checkbox', { name: /^circular economy \d+ projects?$/ }).isChecked());
  assert.ok(await panel.getByRole('searchbox', { name: 'Find a topic' }).evaluate((input) => document.activeElement === input));
});

test('open topic search keeps its query and focus while changing presentation', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?tags=circular-economy');
  const trigger = page.getByRole('button', { name: 'More filters', exact: true });
  await trigger.click();
  const topicSearch = page.getByRole('searchbox', { name: 'Find a topic' });
  await topicSearch.fill('water');
  const initialControl = await trigger.getAttribute('aria-controls');

  await page.setViewportSize({ width: 720, height: 570 });
  const inline = page.locator('#filter-inline').getByRole('region', { name: 'More filters' });
  await inline.waitFor({ timeout: 1500 });
  assert.equal(await trigger.getAttribute('aria-controls'), 'filter-options');
  assert.equal(await topicSearch.inputValue(), 'water');
  assert.ok(await topicSearch.evaluate((input) => document.activeElement === input));
  assert.ok(await inline.getByRole('checkbox', { name: /^circular economy \d+ projects?$/ }).isChecked());

  await page.setViewportSize({ width: 390, height: 844 });
  const modal = page.getByRole('dialog', { name: 'More filters' });
  await modal.waitFor();
  assert.equal(initialControl, 'filter-dialog');
  assert.equal(await trigger.getAttribute('aria-controls'), 'filter-dialog');
  assert.equal(await topicSearch.inputValue(), 'water');
  assert.ok(await topicSearch.evaluate((input) => document.activeElement === input));
  await topicSearch.press('Escape');
  assert.ok(await trigger.evaluate((button) => document.activeElement === button));
});

test('the no-JavaScript index keeps every published project visible', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await openIndex(page, '?q=unmatched-test-query-9595');
  assert.equal(await search(page).count(), 0, 'No inert search box is exposed');
  assert.ok(await page.getByText('Search and filters are unavailable. Showing all listed projects.').isVisible());
  const contribute = page.getByRole('contentinfo').getByRole('link', { name: 'Read the contribution guide on GitHub', exact: true });
  assert.equal(await contribute.count(), 1, 'The contribution guide is linked from the catalogue');
  assert.match(await contribute.getAttribute('href'), /\/CONTRIBUTING\.md$/);
  assert.ok(await page.getByRole('contentinfo').getByText(/documented CML contribution/).isVisible());
  for (const project of projects) {
    assert.ok(await projectLink(page, project).isVisible(), `${project.name} is missing from the no-JavaScript index`);
  }
  await assertNoOverflow(page);
});

test('mobile detail puts the primary action above the DOI without horizontal scrolling', async (t) => {
  const page = await openPage(t);
  await page.goto(new URL(projectPath(r9lab), root).href);
  const primary = page.getByRole('link', { name: 'Browse teardown records', exact: true });
  assert.equal(await primary.getAttribute('href'), 'https://app.r9lab.io/products');
  const doi = page.getByRole('main').locator(`a[href="https://doi.org/${r9labReleaseDoi}"]`).first();
  assert.ok(await primary.isVisible(), 'The project demo is visible');
  assert.ok(await doi.isVisible(), 'The project DOI remains available');
  assert.ok((await primary.boundingBox()).y < (await doi.boundingBox()).y, 'The demo goes above ancillary metadata');
  await assertNoOverflow(page);
});

test('research figures, their provenance, and research trails work without JavaScript', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await openIndex(page);
  await page.getByRole('link', { name: 'See the laptop teardown', exact: true }).click();
  assert.equal(new URL(page.url()).hash, '#teardown');
  assert.ok(await page.getByText('Cooling fan', { exact: true }).isVisible());
  assert.equal(await page.locator('#teardown a').getAttribute('href'), 'https://app.r9lab.io/products/464');
  await page.getByRole('region', { name: 'Related projects' }).getByRole('link', { name: 'r9cam', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, new URL('projects/r9cam/', root).pathname);

  await page.goto(new URL('projects/ramascene/', root).href);
  assert.ok(await page.getByText(/published RaMa-Scene scenario, not a forecast/).isVisible());
  assert.equal(await page.locator('.scenario-source a').getAttribute('href'), 'https://doi.org/10.1111/jiec.13046');
  await assertNoOverflow(page);
});

test('the mobile filter dialog restores keyboard focus under reduced motion', async (t) => {
  const page = await openPage(t, { reducedMotion: 'reduce' });
  await openIndex(page);
  const trigger = page.getByRole('button', { name: 'More filters', exact: true });
  const panel = page.getByRole('dialog', { name: 'More filters' });
  await trigger.press('Enter');
  await panel.waitFor();
  assert.ok(await panel.evaluate((element) => element.matches('dialog:modal')));
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate((button) => document.activeElement === button));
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
  assert.match(await page.locator('.scenario-explorer').getByRole('status').innerText(), /United States.*0\.01% higher/);
  assert.match(await comparison.locator('[data-selected]').innerText(), /United States/);
  assert.equal(await comparison.getByRole('listitem').count(), 3);
  assert.ok(await page.getByRole('link', { name: /Donati et al/ }).isVisible());
  await picker.press('Home');
  assert.equal(await picker.inputValue(), '');
  assert.equal(await comparison.locator('[data-selected]').count(), 0);
  assert.match(await page.locator('.scenario-explorer').getByRole('status').innerText(), /Negative values mean lower emissions/);

  const fallback = await openPage(t, { javaScriptEnabled: false });
  await fallback.goto(route.href);
  assert.equal(await fallback.getByLabel('Explore a region').isVisible(), false);
  assert.equal(await fallback.locator('.comparison').getByRole('listitem').count(), 3);
});

test('native page jumps move keyboard focus to the labelled destination without scripting', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await page.goto(new URL('projects/r9lab/', root).href);
  for (const [label, target] of [
    ['Skip to content', '#main'],
    ['Worked example', '#teardown'],
    ['Resources', '#project-resources'],
    ['Related projects', '#related-projects'],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).press('Enter');
    await page.waitForURL((url) => url.hash === target);
    await page.locator(`${target}:focus`).waitFor();
  }
});

test('worked-example links land on the question and provenance in forced colors', async (t) => {
  const page = await openPage(t, { forcedColors: 'active' });
  await openIndex(page);
  for (const [label, hash, track, fill] of [
    ['See the laptop teardown', '#teardown', '.mass-track', '::before'],
    ['See the recycled-steel scenario', '#steel-scenario', '.comparison-track', '::after'],
    ['See the methods map', '#project-preview', null, null],
  ]) {
    await page.getByRole('link', { name: label, exact: true }).click();
    assert.equal(new URL(page.url()).hash, hash);
    const evidence = page.locator(`${hash}:target`);
    await evidence.getByRole('heading', { level: 2 }).waitFor();
    const rule = await evidence.evaluate((element) => {
      const style = getComputedStyle(element, '::before');
      return { duration: style.animationDuration, content: style.content, background: style.backgroundColor };
    });
    assert.equal(rule.duration, '0s');
    assert.equal(rule.content, '""');
    assert.notEqual(rule.background, 'rgba(0, 0, 0, 0)');
    if (track) {
      const [background, foreground] = await page.locator(track).first().evaluate((element, pseudo) => [
        getComputedStyle(element).backgroundColor, getComputedStyle(element, pseudo).backgroundColor,
      ], fill);
      assert.notEqual(background, foreground, 'The plotted value is distinct from its track');
    }
    await openIndex(page);
  }
});

test('record topics open and focus the matching catalogue results at enlarged text', async (t) => {
  const page = await openPage(t);
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.style.fontSize = '200%';
  }));
  await page.goto(new URL('projects/r9lab/', root).href);
  await page.getByRole('link', { name: 'circular economy', exact: true }).click();
  await page.waitForURL((url) => url.searchParams.get('tags') === 'circular-economy' && url.hash === '#catalogue-results-title');
  await page.getByRole('button', { name: 'Remove topic: circular economy', exact: true }).waitFor();
  const heading = page.locator('#catalogue-results-title');
  await page.waitForFunction(() => document.activeElement?.id === 'catalogue-results-title');
  const box = await heading.boundingBox();
  assert.ok(box.y >= 4 && box.y + box.height <= viewport.height, 'The matching heading and its focus ring are in view');
});

test('only the selected comparison tint animates, and reduced motion is immediate', async (t) => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await openPage(t, { reducedMotion });
    await page.goto(new URL('projects/ramascene/', root).href);
    const rows = page.locator('.comparison li');
    const before = await rows.first().boundingBox();
    await page.getByLabel('Explore a region').selectOption({ label: 'United States' });
    const row = rows.filter({ hasText: 'United States' });
    assert.equal(await row.getAttribute('data-selected'), '');
    assert.match(await page.locator('.scenario-explorer').getByRole('status').textContent(), /0\.01% higher/);
    const [times, property] = await row.evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.transitionDuration, style.transitionProperty];
    });
    assert.equal(times, reducedMotion === 'reduce' ? '0s' : '0.14s');
    if (reducedMotion !== 'reduce') assert.equal(property, 'background-color');
    assert.deepEqual(await rows.first().boundingBox(), before);
  }
});

test('worked-example jumps mark the arrival without moving the example layout', async (t) => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await openPage(t, { reducedMotion });
    await page.goto(new URL('projects/r9lab/', root).href);
    const example = page.locator('#teardown');
    const before = await example.evaluate((element) => element.offsetTop);
    await page.getByRole('link', { name: 'Worked example', exact: true }).click();
    assert.equal(new URL(page.url()).hash, '#teardown');
    const after = await example.evaluate((element) => {
      const rule = getComputedStyle(element, '::before');
      return { top: element.offsetTop, rule: rule.content, duration: rule.animationDuration };
    });
    assert.equal(after.top, before);
    assert.equal(after.rule, '""');
    assert.equal(after.duration, reducedMotion === 'reduce' ? '0s' : '0.4s');
  }
});

test('proposed listings keep their status in the index and on the detail page', async (t) => {
  const proposal = projects.find(({ status }) => status === 'proposal');
  if (!proposal) return t.skip('No proposed entries in the current collection');

  const page = await openPage(t, { javaScriptEnabled: false });
  await openIndex(page);
  const title = page.getByRole('link', { name: proposal.name, exact: true });
  const row = page.getByRole('listitem').filter({ has: title });
  assert.ok(await row.getByText('Gallery listing under review', { exact: true }).isVisible());
  await title.click();
  await page.waitForURL((url) => url.pathname === projectPath(proposal));
  await page.getByText(/Gallery listing under review/).waitFor();
});

test('the catalogue keeps its identity and reflows from 320px to desktop', async (t) => {
  for (const width of [320, 390, 768, 1024, 1280]) {
    const page = await openPage(t, { viewport: { width, height: 800 } });
    await openIndex(page);
    const heading = page.getByRole('heading', { level: 1 });
    assert.equal(await heading.count(), 1);
    assert.match(await heading.textContent(), /Research tools and data/i);
    assert.equal(await page.getByRole('link', { name: 'Institute of Environmental Sciences (CML)' }).getAttribute('href'),
      'https://www.universiteitleiden.nl/en/science/environmental-sciences');
    assert.ok(await search(page).isVisible());
    await assertNoOverflow(page);
  }
});

test('filters fit short phones and disclose in flow on desktop', async (t) => {
  for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const page = await openPage(t, { viewport: size, reducedMotion: 'reduce' });
    await openIndex(page, '?tags=circular-economy');
    const trigger = page.getByRole('button', { name: 'More filters', exact: true });
    const panel = page.getByRole('dialog', { name: 'More filters' });
    await trigger.click();
    assert.ok(await page.getByRole('combobox', { name: 'Department' }).isVisible());
    assert.ok(await page.getByRole('searchbox', { name: 'Find a topic' }).isVisible());
    assert.ok(await page.getByRole('checkbox', { name: /^circular economy \d+ projects?$/ }).isChecked());
    if (size.width < 600) {
      const rect = await panel.boundingBox();
      assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= size.width + 1
        && rect.y >= 0 && rect.y + rect.height <= size.height + 1, 'The mobile dialog fits the viewport');
      await page.keyboard.press('Escape');
      await panel.waitFor({ state: 'hidden' });
    } else {
      assert.equal(await panel.isVisible(), false, 'Desktop More filters is not a dialog');
      await trigger.click();
    }
    await assertNoOverflow(page);
  }
});

test('desktop filters keep a path to matching results beside the last topic', async (t) => {
  const page = await openPage(t, { viewport: { width: 768, height: 768 } });
  await openIndex(page);
  const trigger = page.getByRole('button', { name: 'More filters', exact: true });
  await trigger.click();
  await page.getByRole('checkbox', { name: /^water quality \d+ projects?$/ }).check();
  await page.getByRole('button', { name: 'Show 1 project', exact: true }).click({ timeout: 1500 });
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.match(await page.locator('#result-line').textContent(), /^1 of /);
  assert.ok(await page.locator('#catalogue-results-title').evaluate((heading) => heading === document.activeElement));
});

test('filter panels send zero matches to the catalogue recovery', async (t) => {
  for (const width of [390, 768]) {
    const page = await openPage(t, { viewport: { width, height: 768 } });
    await openIndex(page, '?type=data');
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    await page.getByRole('checkbox', { name: /^Brightway \d+ projects?$/ }).check();
    await page.getByRole('button', { name: 'Back to catalogue', exact: true }).click();
    assert.ok(await page.locator('#catalogue-results-title').evaluate((heading) => heading === document.activeElement));
    assert.ok(await page.getByRole('button', { name: 'Show all projects', exact: true }).isVisible());
  }
});

test('catalogue search and scenario controls have room at 200% text', async (t) => {
  const page = await openPage(t);
  const enlarged = ':root { font-size: 200%; }';
  await openIndex(page, '?q=recycling&tags=circular-economy');
  await page.addStyleTag({ content: enlarged });
  const input = await search(page).boundingBox();
  const clear = await page.getByRole('button', { name: 'Clear search', exact: true }).boundingBox();
  const filters = await page.getByRole('button', { name: 'More filters', exact: true }).boundingBox();
  assert.ok(clear.x > input.x && clear.x + clear.width <= input.x + input.width + 1, 'The clear action fits inside search');
  assert.ok(filters.y >= input.y + input.height, 'Filters move below search when text needs the room');
  await assertNoOverflow(page);

  for (const width of [390, 960]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(new URL('projects/ramascene/', root).href);
    await page.addStyleTag({ content: enlarged });
    const picker = page.getByRole('combobox', { name: 'Explore a region' });
    await picker.waitFor();
    assert.ok((await picker.boundingBox()).width >= 240, `The selected region has room at ${width}px`);
    await picker.selectOption('China');
    assert.match(await page.locator('.scenario-explorer [role="status"]').textContent(), /China/);
    await assertNoOverflow(page);
  }
});

test('the mobile filter dialog scrolls without moving the catalogue behind it', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  const position = await page.evaluate(() => window.scrollY);
  await page.mouse.move(160, 20);
  await page.mouse.wheel(0, 500);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await page.evaluate(() => window.scrollY), position);
  const body = panel.locator('.catalogue-filter-body');
  const area = await body.boundingBox();
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2);
  await page.mouse.wheel(0, 400);
  await page.waitForFunction(() => document.querySelector('#filter-dialog .catalogue-filter-body').scrollTop > 0);
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => window.scrollY), position);
});

test('typing to filter topics does not move the focused field or sheet actions', async (t) => {
  const page = await openPage(t, { reducedMotion: 'reduce' });
  await openIndex(page);
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'More filters' });
  const input = sheet.getByRole('searchbox', { name: 'Find a topic' });
  const button = sheet.getByRole('button', { name: /Show \d+ projects?/ });
  await input.focus();
  const field = await input.boundingBox();
  const action = await button.boundingBox();
  for (const text of ['lifecycle', 'no matching topic', '']) {
    await input.fill(text);
    assert.ok(Math.abs((await input.boundingBox()).y - field.y) < 1, 'The topic input stays in place');
    assert.ok(Math.abs((await button.boundingBox()).y - action.y) < 1, 'The results action stays in place');
    assert.equal(await input.evaluate((element) => document.activeElement === element), true);
  }
});

test('the mobile sheet has one vertical scroll area at short and tall sizes', async (t) => {
  for (const [width, height, enlarged] of [[320, 256, true], [390, 844, false]]) {
    const page = await openPage(t, { viewport: { width, height } });
    await openIndex(page);
    if (enlarged) await page.addStyleTag({ content: ':root { font-size: 200%; }' });
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'More filters' });
    const owners = await sheet.evaluate((dialog) =>
      [dialog, ...dialog.querySelectorAll('section, article, div')].filter((element) =>
        /^(auto|scroll)$/.test(getComputedStyle(element).overflowY)
        && element.scrollHeight - element.clientHeight > 1
      ).map((element) => element.className || element.id)
    );
    assert.equal(owners.length, 1, `Vertical scroll owners at ${width} × ${height}: ${owners.join(', ')}`);
  }
});

test('short phone filter dialog keeps fields and actions usable at enlarged text', async (t) => {
  for (const textSize of ['125%', '200%']) {
    const page = await openPage(t, { viewport: { width: 320, height: 256 } });
    await openIndex(page);
    await page.addStyleTag({ content: `html { font-size: ${textSize}; }` });
    await page.getByRole('button', { name: 'More filters', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'More filters' });
    const department = panel.getByRole('combobox', { name: 'Department' });
    const action = panel.getByRole('button', { name: /Show \d+ projects?/ });
    if (textSize === '125%') {
      const actionBox = await action.boundingBox();
      assert.ok(actionBox.y >= 0 && actionBox.y + actionBox.height <= 256, 'The results action stays on screen');
    }
    await department.focus();
    await department.scrollIntoViewIfNeeded();
    assert.ok(await department.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return element.contains(hit);
    }), `Department remains unobscured at ${textSize}`);
    await department.selectOption('Industrial Ecology');
    assert.equal(new URL(page.url()).searchParams.get('dept'), 'Industrial Ecology');
    await action.click();
    await panel.waitFor({ state: 'hidden' });
    await assertNoOverflow(page);
  }
});

test('topic counts reflect the rest of the search without treating topics as exclusive', async (t) => {
  const page = await openPage(t, { viewport: { width: 1280, height: 900 } });
  await openIndex(page, '?q=steel');
  const more = page.getByRole('button', { name: 'More filters', exact: true });
  await more.click();
  const panel = page.getByRole('region', { name: 'More filters' });
  const unrelated = panel.getByRole('checkbox', { name: /^water quality \d+ projects?$/ });
  const scenarios = panel.getByRole('checkbox', { name: /^scenarios \d+ projects?$/ });
  await panel.getByRole('checkbox', { name: 'water quality 0 projects', exact: true }).waitFor();
  await panel.getByRole('checkbox', { name: 'scenarios 1 project', exact: true }).waitFor();
  assert.ok(await unrelated.isEnabled());
  assert.equal(await unrelated.locator('..').locator('.topic-total').textContent(), '0');

  await page.getByRole('button', { name: /^Dataset \d+ projects?$/ }).click();
  await panel.getByRole('checkbox', { name: 'scenarios 0 projects', exact: true }).waitFor();
  await page.getByRole('button', { name: 'All types', exact: true }).click();
  await panel.getByRole('checkbox', { name: 'scenarios 1 project', exact: true }).waitFor();
  const department = panel.getByRole('combobox', { name: 'Department' });
  await department.selectOption('Environmental Biology');
  await panel.getByRole('checkbox', { name: 'scenarios 0 projects', exact: true }).waitFor();
  await department.selectOption('');
  await panel.getByRole('checkbox', { name: 'scenarios 1 project', exact: true }).waitFor();

  await unrelated.check();
  await panel.getByRole('checkbox', { name: 'scenarios 1 project', exact: true }).waitFor();
  await scenarios.check();
  assert.match(await page.locator('#result-line').textContent(), /1 of/);
  await search(page).fill('r9cam');
  await panel.getByRole('checkbox', { name: 'scenarios 0 projects', exact: true }).waitFor();
});

test('enlarged mobile topic search is not clipped by the filter sheet', async (t) => {
  for (const [width, height] of [[320, 568], [500, 417], [500, 256], [600, 300]]) {
    await t.test(`${width} × ${height}`, async (t) => {
      const page = await openPage(t, { viewport: { width, height } });
      await openIndex(page, '?q=r9&tags=lifecycle-assessment');
      await page.addStyleTag({ content: 'html { font-size: 200%; }' });
      await page.getByRole('button', { name: 'More filters', exact: true }).click();
      const sheet = page.getByRole('dialog', { name: 'More filters' });
      const input = sheet.getByRole('searchbox', { name: 'Find a topic' });
      await input.fill('zzzzz');
      await input.scrollIntoViewIfNeeded();
      assert.ok(await input.evaluate((field) => {
        const rect = field.getBoundingClientRect();
        const x = rect.x + rect.width * 0.25;
        return document.elementFromPoint(x, rect.top + 4) === field
          && document.elementFromPoint(x, rect.bottom - 4) === field;
      }), 'The entire input must fit in the active scroll area');
      await sheet.getByText('No topics match. Try another word.').scrollIntoViewIfNeeded();
      assert.ok(await sheet.getByText('No topics match. Try another word.').isVisible());
      await sheet.getByRole('button', { name: 'Back to catalogue', exact: true }).click();
      await sheet.waitFor({ state: 'hidden' });
    });
  }
});

test('clear filters in the phone sheet is available only when there are facets', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?q=steel');
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  const clear = panel.getByRole('button', { name: 'Clear filters', exact: true });
  assert.ok(await clear.isDisabled());
  await panel.getByRole('checkbox', { name: /^scenarios \d+ projects?$/ }).check();
  assert.ok(await clear.isEnabled());
  await clear.click();
  assert.ok(await clear.isDisabled());
  assert.equal(await search(page).inputValue(), 'steel');
  assert.ok(await panel.getByRole('heading', { name: 'More filters' })
    .evaluate((heading) => heading === document.activeElement));
});

test('topic search can be cleared in place without dropping a selected topic', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 568 } });
  await openIndex(page, '?tags=circular-economy');
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  const topicSearch = panel.getByRole('searchbox', { name: 'Find a topic' });
  await topicSearch.fill('unmatched-topic-9595');
  await panel.getByText('No topics match. Try another word.').waitFor();
  const clear = panel.getByRole('button', { name: 'Clear topic search', exact: true });
  await clear.focus({ timeout: 1500 });
  await clear.press('Enter');
  assert.equal(await topicSearch.inputValue(), '');
  assert.ok(await topicSearch.evaluate((input) => input === document.activeElement));
  assert.ok(await panel.getByRole('checkbox', { name: /^circular economy \d+ projects?$/ }).isChecked());
  assert.ok(await panel.getByRole('checkbox', { name: /^water quality \d+ projects?$/ }).isVisible());
  assert.equal(await clear.count(), 0);
});

test('enlarged active filters show full labels at 320 pixels', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 844 } });
  await openIndex(page, '?dept=Industrial%20Ecology&tags=circular-economy,input-output-analysis');
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  const facets = page.getByRole('group', { name: 'Active filters' });
  const labels = await facets.locator('button span').evaluateAll((spans) =>
    spans.map((span) => ({ text: span.textContent, fits: span.scrollWidth <= span.clientWidth + 1 })),
  );
  assert.equal(labels.length, 3);
  assert.deepEqual(labels.filter(({ fits }) => !fits), []);
  assert.ok(await page.getByRole('button', { name: 'See more active filters', exact: true }).isVisible());
  await assertNoOverflow(page);
});

test('the active-filter pager updates when text is enlarged without resizing the viewport', async (t) => {
  for (const [width, tags] of [[320, 'circular-economy,open-data'], [390, 'grafana,brightway']]) {
    const page = await openPage(t, { viewport: { width, height: 844 } });
    await openIndex(page, `?tags=${tags}`);
    await page.addStyleTag({ content: ':root { font-size: 200%; }' });
    const pager = page.getByRole('button', { name: 'See more active filters', exact: true });
    await pager.waitFor({ timeout: 5000 });
    await pager.press('Enter');
    const back = page.getByRole('button', { name: 'Back to first active filters', exact: true });
    await back.waitFor();
    assert.ok(await back.evaluate((button) => button === document.activeElement));
  }
});

test('an unlisted URL filter remains removable without overtaking the enlarged layout', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 844 } });
  const topic = 'unlisted' + 'x'.repeat(208);
  await openIndex(page, `?tags=circular-economy,${topic}`);
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  const chip = page.getByRole('button', { name: `Remove topic: Unlisted: ${topic} (no projects)`, exact: true });
  const chipBounds = await chip.boundingBox();
  assert.ok(chipBounds && chipBounds.height < 160, 'An unavailable value must not expand the chip lane');
  await chip.focus();
  await chip.press('Enter');
  assert.equal(new URL(page.url()).searchParams.get('tags'), 'circular-economy');
  assert.ok(await page.getByRole('button', { name: 'Remove topic: circular economy', exact: true })
    .evaluate((button) => button === document.activeElement));
  await assertNoOverflow(page);
});

test('mobile zero-result filter combinations can be recovered inside the dialog', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?type=data');
  const trigger = page.getByRole('button', { name: 'More filters', exact: true });
  await trigger.click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  await panel.getByRole('checkbox', { name: /^Brightway \d+ projects?$/ }).check();
  assert.match(await panel.locator('#filter-result-count').textContent(), /No matching projects|0 projects|0 matching projects/i);
  await panel.getByRole('button', { name: 'Clear filters', exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.has('tags'), false);
  assert.doesNotMatch(await panel.locator('#filter-result-count').textContent(), /No matching projects|^0 projects/i);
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

test('project resources link related records and keep verified citation destinations', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await page.goto(new URL('projects/r9lab/', root).href);
  const related = page.getByRole('region', { name: 'Related projects' });
  const resources = page.getByRole('region', { name: 'Resources' });
  assert.ok(await related.getByRole('link', { name: 'r9cam', exact: true }).isVisible());
  assert.equal(await resources.getByRole('link', { name: 'R9lab vocabulary' }).getAttribute('href'),
    'https://github.com/simonvanlierde/r9lab-vocabulary');
  assert.ok(await page.getByRole('link', { name: r9labReleaseDoi, exact: true }).isVisible());

  await page.goto(new URL('projects/ramascene/', root).href);
  assert.equal(await page.locator('.primary-action').getAttribute('href'), 'https://rama-scene.readthedocs.io/en/latest/');
  assert.equal(await resources.getByRole('link', { name: 'Read the paper' }).getAttribute('href'), 'https://doi.org/10.1111/jiec.13046');
  assert.match(await page.locator('#steel-scenario-caption').textContent(), /Total production greenhouse gas emissions by region/);
  assert.equal(await page.getByRole('link', { name: 'open RaMa-Scene Explorer' }).getAttribute('href'), new URL('projects/ramascene-explorer/', root).pathname);
  await related.getByRole('link', { name: 'RaMa-Scene Explorer' }).click();
  const explorer = new URL('projects/ramascene-explorer/', root);
  await page.waitForURL(explorer.href);
  await related.getByRole('link', { name: 'RaMa-Scene', exact: true }).waitFor();
  assert.ok(await resources.getByRole('link', { name: 'Scenario definitions' }).isVisible());
  assert.ok(await page.getByRole('link', { name: citations['ramascene-explorer'].citation.DOI, exact: true }).isVisible());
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
    const preview = page.locator('#project-preview');
    assert.equal(await preview.isVisible(), id !== 'r9lab');
    if (id !== 'r9lab') {
      // naturalWidth of a srcset <img> is scaled by its w descriptor, so decode the chosen file on its own.
      const chosen = await preview.locator('img').evaluate(async (img) => {
        const file = new Image();
        file.src = img.currentSrc;
        await file.decode();
        return { src: img.currentSrc, complete: img.complete, width: file.naturalWidth };
      });
      assert.ok(chosen.complete && chosen.src.endsWith('/preview-800w.webp') && chosen.width === 800, JSON.stringify(chosen));
    }

    await openIndex(page);
  }

  const activity = projects.find(({ id }) => id === 'activity-browser');
  const activityIcon = new URL('project-media/activity-browser/icon.png', root).pathname;
  const activityTitle = projectLink(page, activity);
  const mark = activityTitle.locator('img');
  assert.equal(await mark.getAttribute('src'), activityIcon);
  assert.equal(await mark.getAttribute('alt'), '');
  assert.ok(await mark.evaluate((img) => img.complete && img.naturalWidth === 64 && img.naturalHeight === 64));
  await activityTitle.click();
  assert.equal(await page.locator('.detail-title img').getAttribute('src'), activityIcon);
  assert.equal(await localShare(), fallback.href);
});

test('search ranks names first, restores browse order and preserves correct keyboard navigation', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const links = page.locator('#project-register > li:not([hidden]) h3 a');
  const browseOrder = await links.allTextContents();
  const explorer = projects.find(({ id }) => id === 'ramascene-explorer');
  await search(page).fill('ramascene explorer');
  const firstUrl = new URL(await links.first().getAttribute('href'), root);
  assert.equal(firstUrl.pathname, projectPath(explorer));
  assert.equal(firstUrl.searchParams.get('q'), 'ramascene explorer');
  await search(page).press('Enter');
  assert.ok(await links.first().evaluate((element) => element === document.activeElement), 'Enter focuses the ranked first result');
  await page.getByRole('button', { name: 'Clear search', exact: true }).click();
  assert.deepEqual(await links.allTextContents(), browseOrder);
  assert.ok(await page.getByText('Gallery listing under review', { exact: true }).first().isVisible());
});

test('record shortcuts precede evidence on a narrow phone and distinguish licence from citation', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 667 }, javaScriptEnabled: false });
  for (const [slug, label, anchor] of [
    ['ramascene', 'Licence', '#steel-scenario'],
    ['ramascene-explorer', 'Citation and reuse', '#project-preview'],
  ]) {
    await page.goto(new URL(`projects/${slug}/`, root).href);
    const jump = page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: label, exact: true });
    const [shortcut, evidence] = await Promise.all([jump.boundingBox(), page.locator(anchor).boundingBox()]);
    assert.ok(shortcut.y + shortcut.height <= Math.min(evidence.y, 667), 'The shortcut must fit before the evidence in the first viewport');
    await jump.click();
    assert.equal(new URL(page.url()).hash, '#project-citation');
    assert.ok(await page.locator('#project-citation').getByRole('heading', { name: label, exact: true }).isVisible());
  }
});

test('four record shortcuts use two balanced rows only on narrow screens', async (t) => {
  const page = await openPage(t, { viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  await page.goto(new URL('projects/ramascene/', root).href);
  const links = page.getByRole('navigation', { name: 'On this page' }).getByRole('link');
  assert.equal(await links.count(), 4);
  const rows = () => links.evaluateAll((items) => items.map((item) => item.getBoundingClientRect().top));
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    const [first, second, third, fourth] = await rows();
    assert.equal(first, second, 'The first row contains two shortcuts');
    assert.ok(second < third, 'The next pair is on a new row');
    assert.equal(third, fourth, 'The second row contains two shortcuts');
    await assertNoOverflow(page);
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  assert.equal(new Set(await rows()).size, 1, 'Desktop shortcuts stay on one row');
});

test('the built missing-page screen keeps a static path back to the catalogue', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await page.goto(new URL('404.html', root).href);
  assert.ok(await page.getByRole('heading', { name: 'Page not found', exact: true }).isVisible());
  await page.getByRole('link', { name: 'Browse the project catalogue', exact: true }).click();
  assert.equal(new URL(page.url()).pathname, root.pathname);
});

test('EXIOBASE distinguishes the dataset record from the cited release', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  const dataset = projects.find(({ id }) => id === 'exiobase-3');
  const release = citations[dataset.id].citation.DOI;
  await page.goto(new URL(projectPath(dataset), root).href);
  const primary = page.getByRole('link', { name: 'View dataset record', exact: true });
  assert.equal(await primary.getAttribute('href'), `https://doi.org/${dataset.doi}`);
  const reference = page.locator('#project-citation');
  const explanation = reference.getByText(/lists all versions/i);
  assert.ok(await explanation.isVisible());
  assert.equal(await explanation.getByRole('link', { name: 'dataset record' }).getAttribute('href'), `https://doi.org/${dataset.doi}`);
  assert.equal(await reference.locator('.citation-line').getByRole('link', { name: release, exact: true }).getAttribute('href'), `https://doi.org/${release}`);
});

test('the citation shortcut exposes its actions on a short phone at 200% text', async (t) => {
  for (const javaScriptEnabled of [true, false]) {
    const page = await openPage(t, { javaScriptEnabled, viewport: { width: 320, height: 568 } });
    if (javaScriptEnabled) {
      await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
        value: { async writeText() {} },
      }));
    }
    await page.goto(new URL('projects/exiobase-3/', root).href);
    await page.locator('html').evaluate((html) => { html.style.fontSize = '200%'; });
    const shortcut = page.getByRole('navigation', { name: 'On this page' })
      .getByRole('link', { name: 'Citation and reuse' });
    await shortcut.press('Enter');
    await page.waitForURL((url) => url.hash === '#project-citation', { timeout: 5000 });
    const citation = page.locator('#project-citation');
    const download = citation.getByRole('link', { name: 'Download citation (CSL JSON)' });
    const box = await download.boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= 568,
      'The download must fit in the arrival viewport after opening the citation');
    assert.ok(await citation.evaluate((section) => section === document.activeElement),
      'The no-script anchor must also focus the cited section');
    if (javaScriptEnabled) {
      await page.keyboard.press('Tab');
      assert.ok(await citation.getByRole('button', { name: 'Copy citation' })
        .evaluate((button) => button === document.activeElement));
    }
  }
});

test('records give datasets an appropriate destination and explain R9lab reuse beside the citation', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  for (const project of projects.filter(({ type, doi }) => type === 'data' && doi)) {
    await page.goto(new URL(projectPath(project), root).href);
    const dataAction = page.getByRole('link', { name: 'View dataset record', exact: true });
    assert.equal(await dataAction.getAttribute('href'), `https://doi.org/${project.doi}`);
    assert.ok(await dataAction.isVisible());
  }
  const cmlIa = projects.find(({ id }) => id === 'cml-ia');
  await page.goto(new URL(projectPath(cmlIa), root).href);
  assert.equal(await page.getByRole('link', { name: 'View dataset record', exact: true }).getAttribute('href'), cmlIa.links.docs);
  assert.equal(await page.getByRole('link', { name: 'Read documentation', exact: true }).count(), 0);
  await page.goto(new URL(projectPath(r9lab), root).href);
  const cite = page.locator('#project-citation');
  assert.match(await cite.innerText(), /AGPL-3.0-or-later/);
  assert.match(await cite.innerText(), /CC BY 4.0/);
  assert.match(await cite.innerText(), /plans to release|planned|has not been released/i);
  assert.ok(await cite.getByRole('link', { name: 'Download citation (CSL JSON)', exact: true }).isVisible());
});

test('readable citations copy the displayed reference with its full source address', async (t) => {
  const page = await openPage(t);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(text) {
        if (document.body.hasAttribute('data-deny-copy')) throw new DOMException('Denied', 'NotAllowedError');
        document.body.dataset.copiedCitation = text;
      },
    } });
  });

  for (const [id, source] of [
    ['r9lab', `https://doi.org/${r9labReleaseDoi}`],
    ['monitoring', citations.monitoring.citation.URL],
  ]) {
    await page.goto(new URL(`projects/${id}/`, root).href);
    const citation = page.locator('#project-citation');
    const copy = citation.getByRole('button', { name: 'Copy citation', exact: true });
    const text = (await citation.locator('.citation-line').textContent()).replace(/\s+/g, ' ').trim();
    const label = await citation.locator('.citation-line a').textContent();
    await copy.focus({ timeout: 1500 });
    await copy.press('Enter');
    const status = citation.getByRole('status');
    await status.getByText('Citation copied.', { exact: true }).waitFor();
    assert.equal(await page.locator('body').getAttribute('data-copied-citation'), text.slice(0, -label.length) + source);
    await page.locator('body').evaluate((body) => body.setAttribute('data-deny-copy', ''));
    await copy.press('Enter');
    await status.getByText(/Could not copy the citation/).waitFor();
    assert.ok(await copy.evaluate((button) => button === document.activeElement));
    assert.ok(await citation.getByRole('link', { name: 'Download citation (CSL JSON)' }).isVisible());
  }

  const unsupported = await openPage(t);
  await unsupported.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await unsupported.goto(new URL('projects/r9lab/', root).href);
  assert.equal(await unsupported.getByRole('button', { name: 'Copy citation' }).count(), 0);
  assert.ok(await unsupported.getByRole('link', { name: 'Download citation (CSL JSON)' }).isVisible());
});

test('reviewed project citations download without JavaScript', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  for (const project of projects) {
    await page.goto(new URL(projectPath(project), root).href);
    const link = page.getByRole('link', { name: 'Download citation (CSL JSON)', exact: true });
    const snapshot = citations[project.id];
    assert.equal(await page.getByRole('button', { name: 'Copy citation', exact: true }).count(), 0);
    if (!snapshot) {
      assert.equal(await link.count(), 0, project.id);
      continue;
    }
    const href = await link.getAttribute('href');
    assert.ok(href?.startsWith(new URL('citations/', root).pathname));
    const response = await page.request.get(new URL(href, root).href);
    assert.ok(response.ok(), project.id);
    assert.deepEqual(await response.json(), [snapshot.citation]);
    if (snapshot.citation.DOI) {
      const doi = page.locator('#project-citation').getByRole('link', { name: snapshot.citation.DOI, exact: true });
      assert.equal(await doi.getAttribute('href'), `https://doi.org/${snapshot.citation.DOI}`);
    }
  }
});

test('short research queries find their records without guessing at unrelated requests', async (t) => {
  const page = await openPage(t);
  await openIndex(page);
  const links = page.locator('#project-register > li:not([hidden]) h3 a');
  for (const [q, id] of [
    ['product repair', 'r9lab'], ['pesticides', 'pesticide-atlas'],
    ['DPP', 'data-model-for-digital-product-passports'], ['machine learning', 'ai4ie-resource-hub'],
    ['steel recycling', 'ramascene'], ['recycled steel', 'ramascene'],
    ['laptop', 'r9lab'], ['materials', 'r9lab'], ['what goes into a laptop', 'r9lab'], ['resource guide', 'ai4ie-resource-hub'],
    ['database of flows between industries and countries', 'exiobase-3'],
    ["What's inside a laptop?", 'r9lab'],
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
  const peekUrl = new URL(await peek.getAttribute('href'), root);
  assert.equal(peekUrl.pathname, new URL('projects/ai4ie-resource-hub/', root).pathname);
  assert.equal(peekUrl.searchParams.get('q'), 'AI4IE');
  assert.equal(peekUrl.hash, '#project-preview');
  await peek.click();
  assert.equal(new URL(page.url()).hash, '#project-preview');
  assert.ok(await page.locator('#project-preview').isVisible());
  await page.getByRole('link', { name: 'Back to results', exact: true }).click();
  assert.equal(await search(page).inputValue(), 'AI4IE');
  assert.equal(new URL(page.url()).searchParams.get('type'), 'other');
});

test('submitting an unmatched search reveals recovery without moving focus while typing', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 568 } });
  await openIndex(page);
  const input = search(page);
  await input.fill('unmatched-query-9595');
  assert.ok(await input.evaluate((field) => field === document.activeElement));
  await input.press('Enter');
  const heading = page.getByRole('heading', { name: 'Project catalogue', exact: true });
  assert.ok(await heading.evaluate((target) => target === document.activeElement));
  const recovery = await page.getByRole('button', { name: 'Show all projects' }).boundingBox();
  assert.ok(recovery && recovery.y >= 0 && recovery.y + recovery.height <= 568);
});

test('zero-result recovery can clear facets without losing the query', async (t) => {
  const page = await openPage(t, { viewport: { width: 390, height: 844 } });
  await openIndex(page, '?q=steel&type=data');
  const empty = page.locator('#empty');
  await empty.getByRole('button', { name: 'Clear filters and keep search', exact: true }).click({ timeout: 1500 });
  assert.equal(await search(page).inputValue(), 'steel');
  assert.equal(new URL(page.url()).searchParams.get('type'), null);
  assert.ok(await page.getByRole('link', { name: 'RaMa-Scene', exact: true }).isVisible());
  assert.equal(await page.locator('#catalogue-results-title').evaluate((heading) => heading === document.activeElement), true);
});

test('zero-result recovery clears an unmatched search but keeps useful facets', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?q=unmatched-test-query-9595&type=data&ref=example');
  await page.locator('#empty').getByRole('button', { name: 'Clear search and keep filters', exact: true })
    .click({ timeout: 1500 });
  assert.equal(await search(page).inputValue(), '');
  assert.equal(new URL(page.url()).search, '?ref=example&type=data');
  assert.match(await page.locator('#result-line').textContent(), /[1-9] of/);
  assert.ok(await page.locator('#catalogue-results-title').evaluate((heading) => heading === document.activeElement));
});

test('a topic link explains the full catalogue when scripting is unavailable', async (t) => {
  const page = await openPage(t, { javaScriptEnabled: false });
  await page.goto(new URL('projects/r9lab/', root).href);
  await page.getByRole('link', { name: 'circular economy', exact: true }).click();
  assert.ok(new URL(page.url()).searchParams.has('tags'));
  assert.equal(new URL(page.url()).hash, '#catalogue-results-title');
  await assertFullyShown(page.getByText('Search and filters are unavailable. Showing all listed projects.'), 'The unfiltered catalogue notice');
  assert.equal(await page.locator('#result-line').textContent(), `${projects.length} projects`);
});

test('zero results offers a direct route back to the full catalogue', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page, '?q=unmatched-test-query-9595&type=software&ref=example');
  const reset = page.getByRole('button', { name: 'Show all projects', exact: true });
  await reset.click();
  assert.equal(await search(page).inputValue(), '');
  assert.equal(new URL(page.url()).search, '?ref=example');
  assert.ok(await projectLink(page, first).isVisible());
  assert.ok(await page.locator('#catalogue-results-title').evaluate((heading) => heading === document.activeElement));
});

test('related project links carry the filters back to the original search', async (t) => {
  const page = await openPage(t);
  await openIndex(page, '?q=RaMa-Scene&ref=example');
  await page.getByRole('link', { name: 'RaMa-Scene', exact: true }).click();
  await page.getByRole('region', { name: 'Related projects' })
    .getByRole('link', { name: 'RaMa-Scene Explorer', exact: true }).click();
  assert.equal(new URL(page.url()).searchParams.get('q'), 'RaMa-Scene');
  await page.getByRole('link', { name: 'Back to results', exact: true }).click();
  assert.equal(await search(page).inputValue(), 'RaMa-Scene');
  assert.equal(new URL(page.url()).hash, '#project-ramascene');
  assert.ok(await projectLink(page, projects.find(({ id }) => id === 'ramascene')).evaluate((link) => link === document.activeElement));
});

test('filters use native controls and apply every facet without outside requests', async (t) => {
  const page = await openPage(t, { colorScheme: 'dark' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const external = [];
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === root.origin) return route.continue();
    external.push(route.request().url());
    return route.abort();
  });
  await openIndex(page, '?type=software');
  await page.getByRole('button', { name: 'More filters', exact: true }).press('Enter');
  const panel = page.getByRole('dialog', { name: 'More filters' });
  await panel.waitFor();
  assert.equal(await page.locator('wa-popover,wa-checkbox').count(), 0);
  await panel.getByRole('combobox', { name: 'Department' }).selectOption('Industrial Ecology');
  await panel.getByRole('checkbox', { name: /^circular economy \d+ projects?$/ }).press('Space');
  const query = new URL(page.url()).searchParams;
  assert.equal(query.get('type'), 'software');
  assert.equal(query.get('dept'), 'Industrial Ecology');
  assert.equal(query.get('tags'), 'circular-economy');
  await page.keyboard.press('Escape');
  assert.ok(await projectLink(page, r9lab).isVisible());
  assert.deepEqual(errors, []);
  assert.deepEqual(external, [], 'The filter UI does not fetch assets from a CDN');
});

test('topic search is local, focuses the matching checkbox, and keeps selections on Escape', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page);
  const trigger = page.getByRole('button', { name: 'More filters', exact: true });
  await trigger.click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  const topicSearch = panel.getByRole('searchbox', { name: 'Find a topic' });
  await topicSearch.fill('CIRCULAR-econ');
  assert.equal(new URL(page.url()).search, '');
  assert.equal(await panel.getByRole('checkbox', { name: 'artificial intelligence' }).count(), 0);
  await topicSearch.press('Enter');
  const topic = panel.getByRole('checkbox', { name: /^circular economy \d+ projects?$/ });
  assert.ok(await topic.evaluate((checkbox) => checkbox === document.activeElement));
  await topic.press('Space');
  assert.ok(await topic.isChecked());
  assert.equal(new URL(page.url()).searchParams.get('tags'), 'circular-economy');
  await topicSearch.fill('life‑cycle assessment');
  await panel.getByRole('checkbox', { name: /^life cycle assessment \d+ projects?$/ }).waitFor({ timeout: 1500 });
  await topicSearch.fill('lifecycle');
  assert.ok(await topic.isVisible(), 'A checked topic stays visible while looking for a different topic');
  await topicSearch.press('Enter');
  const lifecycle = panel.getByRole('checkbox', { name: /^life cycle assessment \d+ projects?$/ });
  assert.ok(await lifecycle.evaluate((checkbox) => checkbox === document.activeElement));
  await topicSearch.fill('no-such-topic');
  assert.ok(await panel.getByText(/No topics match/).isVisible());
  assert.ok(await topic.isChecked());
  await topicSearch.press('Escape');
  await topicSearch.waitFor({ state: 'hidden' });
  assert.ok(await trigger.evaluate((button) => button === document.activeElement));
  assert.equal(new URL(page.url()).searchParams.get('tags'), 'circular-economy');
});

test('the mobile dialog can show matching projects with an explicit close action', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 568 } });
  await openIndex(page, '?tags=circular-economy');
  await page.getByRole('button', { name: 'More filters', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'More filters' });
  await panel.getByRole('button', { name: /Show \d+ projects?/ }).click();
  await panel.waitFor({ state: 'hidden' });
  assert.ok(await projectLink(page, r9lab).isVisible());
  await assertNoOverflow(page);
});

test('phone users can discover active filters beyond the first row edge', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page, '?tags=artificial-intelligence,circular-economy,industrial-ecology,life-cycle-assessment,open-data,research-software');
  const more = page.getByRole('button', { name: 'See more active filters', exact: true });
  const facets = page.locator('#active-facets');
  assert.equal(await facets.evaluate((element) => element.scrollLeft), 0);
  await more.press('Enter');
  assert.ok(await facets.evaluate((element) => element.scrollLeft) > 0);
  await page.addStyleTag({ content: ':root { font-size: 200%; }' });
  await page.setViewportSize({ width: 321, height: 680 });
  assert.ok(await facets.evaluate((element) => element.clientWidth) > 44, 'The chip region stays usable at enlarged text');
  await assertNoOverflow(page);
});

test('many active filters can be removed individually with the keyboard', async (t) => {
  const page = await openPage(t, { viewport: { width: 320, height: 680 } });
  await openIndex(page, '?q=product&type=software&dept=Industrial+Ecology&tags=artificial-intelligence,circular-economy,industrial-ecology,life-cycle-assessment,open-data,research-software');
  const remove = page.getByRole('button', { name: 'Remove project type: Software', exact: true });
  await remove.focus();
  await remove.press('Enter');
  const url = new URL(page.url());
  assert.equal(url.searchParams.get('type'), null);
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
  for (const project of projects) {
    const release = citations[project.id]?.citation?.DOI;
    if (!release || release === project.doi) continue;
    await search(page).fill(`https://doi.org/${release}`);
    assert.ok(await projectLink(page, project).isVisible(), release);
    assert.equal(await page.locator('#project-register > li:not([hidden])').count(), 1);
  }
  await search(page).fill('doi: 10.9999/not-in-this-catalogue');
  assert.equal(await page.locator('#result-line').textContent(), 'No matching projects');
});
