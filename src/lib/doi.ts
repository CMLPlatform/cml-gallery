export function doiResolverUrl(doi: string): string {
  return `https://doi.org/${doi.split('/').map((part) => encodeURIComponent(part.toWellFormed())).join('/')}`;
}

/** DOIs are case-insensitive, so `10.1016/J.X` and `10.1016/j.x` name one record. */
export function sameDoi(a: string | undefined, b: string | undefined): boolean {
  return a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase();
}
