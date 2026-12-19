// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';

// GitHub Pages project site: served from https://<org>.github.io/<repo>, so
// `base` must be '/<repo>/'. Repo: CMLPlatform/cml-gallery.
// (For a user/org site or custom domain, set base to '/'.)
export default defineConfig({
  site: 'https://cmlplatform.github.io',
  base: '/cml-gallery/',
  integrations: [mdx()],
  // A <meta> policy: GitHub Pages sets no headers, so frame-ancestors and reporting are not
  // available. default-src 'none' also covers connect, frame, object, media and worker
  // requests; Rum.astro adds its endpoint to connect-src. Inline style attributes stay
  // allowed because components set computed widths and crops with style={...}.
  security: {
    csp: {
      directives: [
        "default-src 'none'",
        "img-src 'self'",
        "font-src 'self'",
        "form-action 'none'",
        "base-uri 'none'",
        "require-trusted-types-for 'script'",
        "trusted-types 'none'",
        'upgrade-insecure-requests',
      ],
      styleDirective: {
        resources: ["'self'", { resource: "'unsafe-inline'", kind: 'attribute' }],
      },
    },
  },
});
