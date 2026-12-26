/**
 * The `src` of an <Embed>, checked at build time. The frame runs with
 * `allow-scripts allow-same-origin`, so a page on the site's own origin could
 * script the gallery through `parent`; only https pages on another origin load.
 */
export function embedSrc(src: string, site: URL | undefined): string {
  const url = URL.parse(src);
  if (url?.protocol !== 'https:' || url.origin === site?.origin) {
    const shared = site ? ` (${site.host} pages share the gallery's origin)` : '';
    throw new Error(`Embed src must be an https URL on another site than the gallery${shared}: ${src}`);
  }
  return src;
}
