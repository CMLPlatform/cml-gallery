import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { allowed } from './check-licenses.mjs';

test('allows only SPDX expressions an MIT project can take', () => {
  const ok = ['MIT', 'mit', 'MIT OR GPL-3.0-only', '(MIT AND ISC) OR GPL-2.0-only'];
  for (const expression of ok) {
    assert.equal(allowed(expression, 'left-pad'), true, expression);
  }
  const refused = ['GPL-3.0-only', 'AGPL-3.0-or-later', 'MIT AND GPL-3.0-only', 'LGPL-2.1-only'];
  for (const expression of [...refused, '(MIT', 'MIT OR', 'WITH', '']) {
    assert.equal(allowed(expression, 'left-pad'), false, expression);
  }
});

test('allows LGPL and OFL only for the packages they are scoped to', () => {
  const cases = [
    ['LGPL-3.0-or-later', 'left-pad', false],
    ['LGPL-3.0-or-later', '@img/sharp-libvips-linux-x64', true],
    ['OFL-1.1', 'not-a-font', false],
    ['OFL-1.1', '@fontsource-variable/newsreader', true],
    ['OFL-1.1', '@fontsource/atkinson-hyperlegible-next', true],
    ['Apache-2.0 AND LGPL-3.0-or-later', '@img/sharp-win32-x64', true],
    ['Apache-2.0 AND LGPL-3.0-or-later AND MIT', '@img/sharp-wasm32', true],
    ['Apache-2.0 AND LGPL-3.0-or-later', 'left-pad', false],
    ['OFL-1.1', '@img/sharp-libvips-linux-x64', false],
  ];
  for (const [expression, name, ok] of cases) {
    assert.equal(allowed(expression, name), ok, `${expression} for ${name}`);
  }
});

test('refuses every WITH exception', () => {
  for (const expression of ['MIT WITH GPL-3.0-only', 'Apache-2.0 WITH LLVM-exception']) {
    assert.equal(allowed(expression, 'left-pad'), false, expression);
  }
});

const script = fileURLToPath(new URL('./check-licenses.mjs', import.meta.url));
const run = (input) => spawnSync(process.execPath, [script], { input, encoding: 'utf8' });

test('checks each package when run as a script', () => {
  const ok = run(JSON.stringify({ MIT: [{ name: 'left-pad', versions: ['1'] }] }));
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /ok {2}MIT: left-pad@1/);
  const bad = run(
    JSON.stringify({
      'LGPL-3.0-or-later': [
        { name: '@img/sharp-libvips-linux-x64', versions: ['1'] },
        { name: 'some-runtime-lib', versions: ['1'] },
      ],
    }),
  );
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /NOT ALLOWED {2}LGPL-3.0-or-later: some-runtime-lib@1/);
  assert.doesNotMatch(bad.stdout, /NOT ALLOWED.*sharp-libvips/);
});

test('fails when pnpm reports no production dependencies', () => {
  for (const input of ['{}', '{"MIT":[]}']) {
    const result = run(input);
    assert.equal(result.status, 1, input);
    assert.match(result.stderr, /pnpm reported no production dependencies/);
  }
});
