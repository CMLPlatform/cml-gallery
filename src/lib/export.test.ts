import assert from 'node:assert/strict';
import { test as it } from 'node:test';
import { DEPARTMENTS, entrySchema } from './entry.ts';
import { entryJsonSchema, toRecord } from './export.ts';

const data = entrySchema.parse({
  name: 'R9lab',
  summary: 'Disassembly data.',
  authors: ['Simon van Lierde'],
  department: 'Industrial Ecology',
  type: 'software',
  links: { repo: 'https://github.com/CMLPlatform/r9lab', image: '/images/r9lab.png' },
});

it('a record carries the frontmatter, the detail URL and the web links', () => {
  assert.deepEqual(toRecord({ id: 'r9lab', data }, 'https://cmlplatform.github.io/cml-gallery/'), {
    id: 'r9lab',
    url: 'https://cmlplatform.github.io/cml-gallery/projects/r9lab/',
    name: 'R9lab',
    summary: 'Disassembly data.',
    authors: ['Simon van Lierde'],
    department: 'Industrial Ecology',
    type: 'software',
    tags: [],
    featured: false,
    links: { repo: 'https://github.com/CMLPlatform/r9lab' },
  });
});

it('the JSON Schema describes the input: defaulted fields are optional', () => {
  const schema = entryJsonSchema();
  assert.deepEqual(schema.required, ['name', 'summary', 'authors', 'department', 'type']);
  assert.deepEqual(schema.properties?.department, { type: 'string', enum: [...DEPARTMENTS] });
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

it('a proposed listing stays marked in the export', () => {
  const proposal = entrySchema.parse({ ...data, status: 'proposal' });
  assert.equal(toRecord({ id: 'r9lab', data: proposal }, 'https://example.org/').status, 'proposal');
  assert.equal(entrySchema.safeParse({ ...data, status: 'approved' }).success, false);
});
