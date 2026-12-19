import assert from 'node:assert/strict';
import { it } from 'node:test';
import { embedSrc } from './embed.ts';

const site = new URL('https://gallery.example.org');
const refused = /Embed src/;

it('an embed loads only an https page from another origin', () => {
  const src = 'https://notebooks.example.org/embed/co2';
  assert.equal(embedSrc(src, site), src);
  for (const bad of [
    'javascript:alert(1)',
    'http://notebooks.example.org/embed/co2',
    'https://gallery.example.org/other-project/',
    '//notebooks.example.org/embed/co2',
    'not a url',
  ]) {
    assert.throws(() => embedSrc(bad, site), refused, bad);
  }
});

it('a refusal names the host whose pages share the gallery origin', () => {
  const src = 'https://gallery.example.org/other-project/';
  assert.throws(() => embedSrc(src, site), {
    message: `Embed src must be an https URL on another site than the gallery (gallery.example.org pages share the gallery's origin): ${src}`,
  });
});
