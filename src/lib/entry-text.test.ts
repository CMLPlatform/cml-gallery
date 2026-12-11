import assert from 'node:assert/strict';
import { test as it } from 'node:test';
import { entrySchema } from './entry.ts';
import { entryJsonSchema } from './export.ts';

const entry = {
  name: 'Trade explorer',
  summary: 'Explore how trade changes the source of emissions.',
  authors: ['A. Author'],
  department: 'Industrial Ecology',
  type: 'software',
};

it('requires a title, summary and each author to contain non-whitespace text', () => {
  for (const draft of [false, true]) {
    const valid = { ...entry, draft };
    assert.deepEqual(entrySchema.parse({ ...valid, authors: [' A. Author '] }).authors, [' A. Author ']);
    for (const blank of [' ', '\t\n', '\u00a0']) {
      assert.equal(entrySchema.safeParse({ ...valid, name: blank }).success, false);
      assert.equal(entrySchema.safeParse({ ...valid, summary: blank }).success, false);
      assert.equal(entrySchema.safeParse({ ...valid, authors: ['A. Author', blank] }).success, false);
    }
  }
});

it('the JSON Schema also rejects blank project text and author names', () => {
  const { name, summary, authors } = entryJsonSchema().properties ?? {};
  assert.ok(authors && typeof authors === 'object');
  for (const field of [name, summary, authors.items]) {
    assert.ok(field && typeof field === 'object' && !Array.isArray(field));
    assert.equal(field.pattern, '\\S');
    const rule = new RegExp(field.pattern);
    assert.ok(rule.test('A. Author'));
    assert.equal(rule.test(' \t\n'), false);
  }
});
