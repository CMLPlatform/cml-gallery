import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';

export async function assertTrailStops(page) {
  const valid = await page.locator('main ol.trail-stops').evaluateAll((lists) =>
    lists.length === 1 &&
    lists[0].children.length > 0 &&
    [...lists[0].childNodes].every((node) =>
      node.nodeType === Node.ELEMENT_NODE
        ? node.matches('li.trail-stop')
        : node.nodeType !== Node.TEXT_NODE || !node.textContent.trim(),
    ),
  );
  assert(valid, `Expected a non-empty list of top-level TrailStops at ${page.url()}`);
}

export async function verifySteelTrail(browser, root, tags) {
  const url = new URL('trails/recycled-steel/', root).href;
  const viewport = { width: 320, height: 800 };
  const datasetUrl = 'https://doi.org/10.5281/zenodo.3533196';
  const context = await browser.newContext({ viewport, javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    assert.equal((await page.goto(url))?.status(), 200, 'The steel trail must be served');

    const main = page.getByRole('main');
    const table = main.getByRole('table', { name: /modelled greenhouse gas emissions/i });
    assert(await table.isVisible(), 'The results table needs an accessible name');
    for (const [region, value] of [
      ['Rest of Europe', '−0.03%'],
      ['China', '−0.02%'],
      ['United States', '+0.01%'],
    ]) {
      const row = table.getByRole('row').filter({
        has: page.getByRole('rowheader', { name: region, exact: true }),
      });
      assert(await row.getByRole('cell', { name: value, exact: true }).isVisible(), `Expected ${region}: ${value}`);
    }

    const dataset = main.getByRole('link', { name: /EXIOBASE v3\.3\.sm, V1/ });
    assert.equal(await dataset.getAttribute('href'), datasetUrl);
    const paper = main.getByRole('link', { name: /Donati et al\./ });
    assert.equal(await paper.getAttribute('href'), 'https://doi.org/10.1111/jiec.13046');
    const exercise = main.getByRole('link', { name: 'section 4.3 of the paper' });
    assert.equal(await exercise.getAttribute('href'), 'https://link.springer.com/article/10.1111/jiec.13046#Sec16');

    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('href'), '#main');
    await page.keyboard.press('Enter');
    assert.equal(new URL(page.url()).hash, '#main');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator(':focus').getAttribute('href'), datasetUrl, 'Tab should resume inside the trail');

    const readingCheck = page.locator('summary').filter({ hasText: 'Check your reading' });
    const details = main.locator('details').filter({ has: readingCheck });
    const summary = details.locator('summary');
    const answer = details.getByText(/−0\.01%/);
    const focused = () => summary.evaluate((element) => element === document.activeElement);
    assert(!(await answer.isVisible()), 'The answer should start closed');
    for (let i = 0; i < 20 && !(await focused()); i++) await page.keyboard.press('Tab');
    assert(await focused(), 'The answer must be reachable by Tab');
    await page.keyboard.press('Space');
    assert(await answer.isVisible(), 'Space must reveal the answer without JavaScript');
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
      'The open trail must fit at 320 CSS pixels',
    );
  } finally {
    await context.close();
  }

  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport, colorScheme });
    try {
      const page = await context.newPage();
      await page.goto(url);
      await page.locator('summary').filter({ hasText: 'Check your reading' }).click();
      const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
      assert.deepEqual(
        violations.map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target) })),
        [],
        `Open steel answer, ${colorScheme}`,
      );
    } finally {
      await context.close();
    }
  }
  console.log('Steel trail: 320px no-JS keyboard, sources and open answer (light and dark) passed.');
  await verifySteelExplorerLayout(browser, root);
}

// The region explorer on the RaMa-Scene record appears once its script runs. Its space is
// reserved from first paint, so the comparison below it must not move when it appears.
async function verifySteelExplorerLayout(browser, root) {
  const url = new URL('projects/ramascene/', root).href;
  for (const width of [320, 390, 768, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    const shifts = [];
    try {
      // Web fonts are refused so their swap, a separate shift, stays out of the measurement.
      await context.route(/\.woff2?$/, (route) => route.abort());
      await context.addInitScript(() => {
        window.layoutShift = 0;
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.layoutShift += entry.value;
        }).observe({ type: 'layout-shift', buffered: true });
        // Note where the comparison sat just before the script reveals the explorer.
        const hidden = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidden');
        Object.defineProperty(HTMLElement.prototype, 'hidden', {
          ...hidden,
          set(value) {
            if (!value && this.matches('.scenario-explorer')) {
              window.comparisonTop = document.querySelector('.comparison').getBoundingClientRect().top;
            }
            hidden.set.call(this, value);
          },
        });
      });
      for (let load = 0; load < 5; load++) {
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'load' });
        await page.getByLabel('Explore a region').waitFor();
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 500))));
        const { moved, shift } = await page.evaluate(() => ({
          moved: document.querySelector('.comparison').getBoundingClientRect().top - window.comparisonTop,
          shift: window.layoutShift,
        }));
        assert.ok(Math.abs(moved) < 1, `At ${width}px the comparison moved ${moved}px when the region explorer appeared`);
        shifts.push(shift);
        await page.close();
      }
    } finally {
      await context.close();
    }
    const perLoad = shifts.map((s) => s.toFixed(4)).join(', ');
    assert.ok(Math.max(...shifts) < 0.01, `RaMa-Scene explorer layout shift per load at ${width}px: ${perLoad}`);
    console.log(`RaMa-Scene explorer at ${width}px: nothing moves when it appears; layout shift per load: ${perLoad}.`);
  }
}
