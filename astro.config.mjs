// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// GitHub Pages project site: served from https://<org>.github.io/<repo>, so
// `base` must be '/<repo>/'. Repo: CMLPlatform/cml-gallery.
// (For a user/org site or custom domain, set base to '/'.)
// CI's pull request preview build sets PREVIEW_BASE=/, as a preview Worker serves from its root.
export default defineConfig({
  site: 'https://cmlplatform.github.io',
  base: process.env.PREVIEW_BASE ?? '/cml-gallery/',
  integrations: [mdx()],
});
