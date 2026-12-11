export function doiResolverUrl(doi: string): string {
  return `https://doi.org/${doi.split('/').map((part) => encodeURIComponent(part.toWellFormed())).join('/')}`;
}
