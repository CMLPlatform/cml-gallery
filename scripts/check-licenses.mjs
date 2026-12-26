// Lists the license of each production dependency and fails on one this project's
// MIT license cannot take. Reads `pnpm licenses list --prod --json` on stdin.
import { realpathSync } from 'node:fs';
import process from 'node:process';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';

// SPDX ids, matched without regard to case. Widen it only for a license that MIT
// can take; for one package, ask its authors or replace it instead.
const ALLOWED = new Set(
  [
    '0BSD',
    'Apache-2.0',
    'BlueOak-1.0.0',
    'BSD-2-Clause',
    'BSD-3-Clause',
    'BSL-1.0',
    'CC0-1.0',
    'CDLA-Permissive-2.0',
    'ISC',
    'MIT',
    'MIT-0',
    'MIT-CMU',
    'MPL-2.0',
    'PSF-2.0',
    'Python-2.0',
    'Unicode-3.0',
    'Unlicense',
    'Zlib',
  ].map((id) => id.toLowerCase()),
);

// Licenses allowed only for the package names they match.
const SCOPED = {
  // The self-hosted fonts, which dist/ ships. The font license covers the font files only.
  'ofl-1.1': /^@fontsource(-variable)?\//,
  // sharp's prebuilt libvips (@img/sharp-libvips-*, and bundled into the win32 and wasm32
  // builds), which Astro runs at build time to resize images; dist/ ships none of it.
  'lgpl-3.0-or-later': /^@img\/sharp-/,
};

// Whether an SPDX expression is allowed for the package `name`: an OR needs one side
// allowed, an AND both. AND binds tighter than OR, and parentheses group. No production
// dependency uses an exception (`WITH`), so any is refused until one is reviewed. A
// malformed expression is refused.
const OPERATORS = new Set(['AND', 'OR', 'WITH']);
export const allowed = (expression, name) => {
  const tokens = expression.match(/[()]|[^\s()]+/g) ?? [];
  let at = 0;
  const peek = () => tokens[at]?.toUpperCase();
  const malformed = () => new Error('malformed SPDX expression');
  // A license id or exception: not missing, not a parenthesis and not an operator.
  const operand = (t) => t !== undefined && !'()'.includes(t) && !OPERATORS.has(t.toUpperCase());
  const term = () => {
    const token = tokens[at++];
    if (token === '(') {
      const ok = anyOf();
      if (tokens[at++] !== ')') throw malformed();
      return ok;
    }
    if (!operand(token)) throw malformed();
    if (peek() === 'WITH') {
      at++;
      if (!operand(tokens[at++])) throw malformed();
      return false;
    }
    const id = token.toLowerCase();
    return ALLOWED.has(id) || (SCOPED[id]?.test(name) ?? false);
  };
  const allOf = () => {
    let ok = term();
    while (peek() === 'AND') {
      at++;
      // term() runs first, so it consumes its tokens even when ok is already false.
      ok = term() && ok;
    }
    return ok;
  };
  const anyOf = () => {
    let ok = allOf();
    while (peek() === 'OR') {
      at++;
      ok = allOf() || ok;
    }
    return ok;
  };
  try {
    const ok = anyOf();
    return ok && at === tokens.length;
  } catch {
    return false;
  }
};

// import.meta.main needs Node 24.2 or later.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const byLicense = JSON.parse(await text(process.stdin));
  if (!Object.values(byLicense).some((packages) => packages.length)) {
    console.error('pnpm reported no production dependencies; check the pnpm licenses command.');
    process.exit(1);
  }
  let failed = false;
  for (const [license, packages] of Object.entries(byLicense)) {
    for (const ok of [true, false]) {
      const group = packages.filter((p) => allowed(license, p.name) === ok);
      if (!group.length) continue;
      failed ||= !ok;
      const names = group.map((p) => `${p.name}@${p.versions.join(',')}`).join(', ');
      console.log(`${ok ? 'ok' : 'NOT ALLOWED'}  ${license}: ${names}`);
    }
  }
  if (failed) {
    console.error("A dependency's license is not in the allow-list in scripts/check-licenses.mjs.");
    process.exit(1);
  }
}
