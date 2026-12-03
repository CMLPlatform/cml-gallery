import { pathToFileURL } from 'node:url';
import projects from '../src/lib/project-media.json' with { type: 'json' };

const MAX_HEAD = 96 * 1024;
const named = { amp: '&', apos: "'", gt: '>', lt: '<', quot: '"' };
const entities = /&(#x[\da-f]+|#\d+|amp|apos|gt|lt|quot);/gi;
const nonMetadata = /<!--[\s\S]*?(?:-->|$)|<(script|style|template|noscript)\b[^>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi;
const tags = /<(meta|link)\b((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi;
const attributes = /([^\s=/"'<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+))/g;

function decode(value) {
  return value.replace(entities, (entity, code) => {
    const key = code.toLowerCase();
    if (key in named) return named[key];
    const hex = key.startsWith('#x');
    const point = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

function sameOrigin(value, page) {
  if (!value) return undefined;
  try {
    const url = new URL(value, page);
    if (url.protocol === 'https:' && url.origin === page.origin && !url.username && !url.password) {
      return url.href;
    }
  } catch {
    // Invalid metadata is not a candidate.
  }
}

export function discover(html, site) {
  const page = new URL(site);
  const icons = [];
  const metadata = new Map();
  for (const [, tag, body] of html.replace(nonMetadata, '').matchAll(tags)) {
    const attr = new Map();
    for (const [, key, double, single, bare] of body.matchAll(attributes)) {
      if (!attr.has(key.toLowerCase())) attr.set(key.toLowerCase(), decode(double ?? single ?? bare));
    }
    const key = (attr.get('property') ?? attr.get('name'))?.toLowerCase();
    if (tag.toLowerCase() === 'meta' && key) {
      const values = metadata.get(key) ?? [];
      if (attr.get('content')) values.push(attr.get('content'));
      metadata.set(key, values);
    }
    if (tag.toLowerCase() === 'link' && attr.get('rel')?.toLowerCase().split(/\s+/).includes('icon')) {
      const url = sameOrigin(attr.get('href'), page);
      if (url) icons.push({ url, svg: new URL(url).pathname.endsWith('.svg') });
    }
  }
  const icon = (icons.find(({ svg }) => svg) ?? icons[0])?.url;
  const preview = ['og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image']
    .flatMap((key) => metadata.get(key) ?? [])
    .map((url) => sameOrigin(url, page))
    .find(Boolean);
  return { icon, preview };
}

export async function readHead(site, request = fetch) {
  const page = new URL(site);
  if (page.protocol !== 'https:' || page.username || page.password) {
    throw new Error('Expected a public HTTPS page');
  }
  const response = await request(site, {
    headers: { accept: 'text/html' },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty response');
  try {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'text/html') {
      throw new Error('Expected an HTML page');
    }
    const decoder = new TextDecoder();
    let html = '';
    let bytes = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return html + decoder.decode();
      html += decoder.decode(value.subarray(0, MAX_HEAD - bytes), { stream: true });
      bytes += value.byteLength;
      const end = html.search(/<\/head\s*>/i);
      if (end >= 0) return html.slice(0, end);
      if (bytes >= MAX_HEAD) throw new Error('Page head exceeds 96 KiB');
    }
  } finally {
    await reader.cancel();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const slugs = process.argv.slice(2);
  for (const slug of slugs.length ? slugs : Object.keys(projects)) {
    try {
      if (!Object.hasOwn(projects, slug)) throw new Error('No approved project site');
      const { site } = projects[slug];
      const result = discover(await readHead(site), site);
      console.log(JSON.stringify({ slug, site, ...result }));
    } catch (error) {
      process.exitCode = 1;
      console.error(`${slug}: ${error.message}`);
    }
  }
}
