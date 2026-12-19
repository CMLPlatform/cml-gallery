import assert from 'node:assert/strict';
import test from 'node:test';
import { allowed } from './check-licenses.mjs';

test('allows only SPDX expressions an MIT project can take', () => {
  const ok = ['MIT', 'mit', 'MIT OR GPL-3.0-only', '(MIT AND ISC) OR GPL-2.0-only'];
  for (const expression of [...ok, 'Apache-2.0 WITH LLVM-exception']) {
    assert.equal(allowed(expression), true, expression);
  }
  const refused = ['GPL-3.0-only', 'AGPL-3.0-or-later', 'MIT AND GPL-3.0-only', 'LGPL-2.1-only'];
  for (const expression of [...refused, '(MIT', 'MIT OR', 'WITH', '']) {
    assert.equal(allowed(expression), false, expression);
  }
});
