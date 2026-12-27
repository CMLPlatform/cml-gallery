#!/usr/bin/env node
// Writes preview.webp (full size) and preview-800w.webp beside every preview PNG in
// src/lib/project-media.json that has showOnPage set. Rerun after adding or replacing one:
//   node scripts/preview-webp.mjs
// The PNG stays the share image; record pages serve the WebP files.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import manifest from '../src/lib/project-media.json' with { type: 'json' };

// sharp is not a direct dependency: it comes with Astro's image service.
let sharp;
try {
  sharp = createRequire(fileURLToPath(import.meta.resolve('astro')))('sharp');
} catch (error) {
  throw new Error(`Cannot load sharp, which comes with Astro's image service. Run pnpm install and check that astro still depends on sharp.\n${error.message}`);
}

for (const { preview } of Object.values(manifest)) {
  if (!preview?.showOnPage) continue;
  const png = fileURLToPath(new URL(`../public/${preview.path}`, import.meta.url));
  const base = png.replace(/\.png$/, '');
  await sharp(png).webp({ quality: 80 }).toFile(`${base}.webp`);
  await sharp(png).resize({ width: 800 }).webp({ quality: 80 }).toFile(`${base}-800w.webp`);
  console.log(`${preview.path}: wrote .webp and -800w.webp`);
}
