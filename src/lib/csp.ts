import { createHash } from "node:crypto";

/** The CSP source for an inline script or style body. */
export const cspHash = (body: string): `sha256-${string}` =>
  `sha256-${createHash("sha256").update(body).digest("base64")}`;
