import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { it } from 'node:test';

// Files in public/ are served as image/svg+xml on the shared github.io origin, where script would run.
// Entities and data: URLs are refused outright, since either can smuggle script past a plain match.
const ACTIVE = /<script|\son[a-z]+\s*=|javascript|foreignObject|<!(?:DOCTYPE|ENTITY)|&#|data:/i;
const root = new URL('../../public/', import.meta.url);

it('served SVG files carry no script', () => {
  const files = globSync('**/*.svg', { cwd: root });
  assert.ok(files.length > 0);
  for (const file of files) {
    assert.doesNotMatch(readFileSync(new URL(file, root), 'utf8'), ACTIVE, file);
  }
});

it('the SVG guard flags script in its encoded and indirect forms', () => {
  for (const snippet of [
    '<script>alert(1)</script>',
    '<rect onload="alert(1)"/>',
    '<a href="javascript:alert(1)">',
    '<a href="javascript&#58;alert(1)">',
    '<a href="&#x6A;avascript:alert(1)">',
    '<!DOCTYPE svg [<!ENTITY s "&#60;script&#62;alert(1)&#60;/script&#62;">]><svg>&s;</svg>',
    '<use href="data:image/svg+xml;base64,PHN2Zz4="/>',
    '<foreignObject><iframe/></foreignObject>',
  ]) {
    assert.match(snippet, ACTIVE, snippet);
  }
  const benign = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>';
  assert.doesNotMatch(benign, ACTIVE);
});
