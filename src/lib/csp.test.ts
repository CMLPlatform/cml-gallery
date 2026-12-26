import assert from "node:assert/strict";
import { it } from "node:test";
import { cspHash } from "./csp.ts";

it("CSP hashes are base64 SHA-256 digests of the exact body", () => {
  assert.equal(cspHash("abc"), "sha256-ungWv48Bz+pBQUDeXa4iI7ADYaOWF3qctBD/YfIAFa0=");
  assert.notEqual(cspHash("abc\n"), cspHash("abc"));
});
