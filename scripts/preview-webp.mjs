#!/usr/bin/env node
// Writes preview.webp (full size) and preview-800w.webp beside every preview PNG in
// src/lib/project-media.json. Rerun after adding or replacing a preview:
//   node scripts/preview-webp.mjs
// The PNG stays the share image; record pages serve the WebP files.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import manifest from '../src/lib/project-media.json' with { type: 'json' };

// sharp comes with Astro as an optional dependency, so resolve it from there.
const sharp = createRequire(fileURLToPath(import.meta.resolve('astro')))('sharp');

for (const { preview } of Object.values(manifest)) {
  if (!preview) continue;
  const png = fileURLToPath(new URL(`../public/${preview.path}`, import.meta.url));
  const base = png.replace(/\.png$/, '');
  await sharp(png).webp({ quality: 80 }).toFile(`${base}.webp`);
  await sharp(png).resize({ width: 800 }).webp({ quality: 80 }).toFile(`${base}-800w.webp`);
  console.log(`${preview.path}: wrote .webp and -800w.webp`);
}
