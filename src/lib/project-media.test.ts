import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { it } from 'node:test';

// Files in public/ are served as image/svg+xml on the shared github.io origin, where script would run.
const ACTIVE = /<script|\son[a-z]+\s*=|javascript:|foreignObject/i;
const root = new URL('../../public/', import.meta.url);

it('served SVG files carry no script', () => {
  const files = globSync('**/*.svg', { cwd: root });
  assert.ok(files.length > 0);
  for (const file of files) {
    assert.doesNotMatch(readFileSync(new URL(file, root), 'utf8'), ACTIVE, file);
  }
});
