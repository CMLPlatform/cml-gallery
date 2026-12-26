import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { it } from 'node:test';

// Astro replaces import.meta.env.BASE_URL at build time; do the same for a subpath site.
const source = stripTypeScriptTypes(readFileSync(new URL('format.ts', import.meta.url), 'utf8'));
const { asset, href } = await import(
  `data:text/javascript,${encodeURIComponent(source.replaceAll('import.meta.env.BASE_URL', '"/gallery/"'))}`
);

it('internal paths get the configured base once', () => {
  assert.equal(href('projects/r9lab/'), '/gallery/projects/r9lab/');
  assert.equal(href('/projects//r9lab/'), '/gallery/projects/r9lab/');
});

it('only root-relative image paths get the base', () => {
  assert.equal(asset('/images/x.png'), '/gallery/images/x.png');
  assert.equal(asset('https://example.org/x.png'), 'https://example.org/x.png');
  assert.equal(asset('//example.org/x.png'), '//example.org/x.png');
});
