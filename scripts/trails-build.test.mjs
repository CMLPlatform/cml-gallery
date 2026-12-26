import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const cli = join(root, 'node_modules/astro/bin/astro.mjs');
const metadata = [
  '---',
  'title: Longitudinal coastal observations',
  'question: What changed at the shoreline?',
  'sources:',
  '  notebook:',
  '    label: Observed in',
  '    name: Field notebook',
  '    url: https://example.com/field-notebook',
].join('\n');
const stop = '<TrailStop title="Start with the field notes">Read the observations.</TrailStop>';
const citedStop =
  '<TrailStop title="Compare field notes" source={props.sources.notebook}>Compare the observations.</TrailStop>';

test('Astro builds and validates research trails', async (t) => {
  // Put the copy under the repo so dependencies resolve without sharing Astro's content store.
  const cache = join(root, '.astro');
  mkdirSync(cache, { recursive: true });
  const project = mkdtempSync(join(cache, 'trails-build-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  for (const path of ['astro.config.mjs', 'package.json', 'public', 'src', 'tsconfig.json']) {
    cpSync(join(root, path), join(project, path), { recursive: true });
  }
  const fixture = join(project, 'src/content/trails/coastal-observations.mdx');
  const build = (body, extraMetadata = '') => {
    writeFileSync(fixture, `${metadata}${extraMetadata}\n---\n\n${body}\n`);
    const result = spawnSync(process.execPath, [cli, 'build'], {
      cwd: project,
      env: { ...process.env, PUBLIC_RUM_ENDPOINT: '', ASTRO_TELEMETRY_DISABLED: '1' },
      encoding: 'utf8',
      timeout: 120_000, // catches a hung build only; a loaded host takes well over 30 s
    });
    if (result.error) throw result.error;
    return { status: result.status, output: result.stdout + result.stderr };
  };

  await t.test('renders two static trails without adding either to the project export', () => {
    const { status, output } = build(`${stop}\n\n${citedStop}`);
    assert.equal(status, 0, output);
    const dist = join(project, 'dist');
    const steel = readFileSync(join(dist, 'trails/recycled-steel/index.html'), 'utf8');
    assert.match(steel, /https:\/\/cmlplatform\.github\.io\/cml-gallery\/trails\/recycled-steel\//);
    assert.match(steel, /https:\/\/doi\.org\/10\.5281\/zenodo\.3533196/);
    assert.match(steel, /EXIOBASE v3\.3\.sm, V1/);
    assert.match(steel, /https:\/\/doi\.org\/10\.1111\/jiec\.13046/);
    assert.match(steel, /<summary[^>]*>Check your reading<\/summary>/);

    const coastal = readFileSync(join(dist, 'trails/coastal-observations/index.html'), 'utf8');
    assert.doesNotMatch(coastal, /<article[^>]*data-thread=/);
    assert.match(coastal, /Start with the field notes/);
    assert.match(coastal, /href="https:\/\/example\.com\/field-notebook"/);

    const exports = JSON.parse(readFileSync(join(dist, 'projects.json'), 'utf8'));
    assert.ok(exports.length > 0);
    assert.ok(exports.every(({ url }) => new URL(url).pathname.startsWith('/cml-gallery/projects/')));
  });

  for (const [description, body, error, extraMetadata] of [
    ['unknown source', citedStop.replace('.notebook}', '.missing}'), /missing source/i],
    ['plain source key', '<TrailStop title="Notebook" source="notebook" />', /missing source/i],
    ['missing title', '<TrailStop>Read the observations.</TrailStop>', /needs a title/i],
    ['blank title', stop.replace('Start with the field notes', ' '), /needs a title/i],
    ['slug override', stop, /unrecognized key.*slug/i, '\nslug: recycled-steel'],
    ['empty trail', '', /Add at least one TrailStop/],
  ]) {
    await t.test(`rejects ${description}`, () => {
      const { status, output } = build(body, extraMetadata);
      assert.notEqual(status, 0, output);
      assert.match(output, error);
    });
  }
});
