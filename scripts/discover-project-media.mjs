import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import projects from '../src/lib/project-media.json' with { type: 'json' };

const MAX_HEAD = 96 * 1024;
const MAX_IMAGE = 600_000;
const githubArt = new Set(['opengraph.githubassets.com', 'repository-images.githubusercontent.com']);
const githubAvatars = new Set(['avatars.githubusercontent.com']);
const named = { amp: '&', apos: "'", gt: '>', lt: '<', quot: '"' };
const entities = /&(#x[\da-f]+|#\d+|amp|apos|gt|lt|quot);/gi;
// NOTE: a failed match must not rescan the rest of the head from every `<`, which made crafted heads quadratic.
const nonMetadata = /<!--[\s\S]*?(?:-->|$)|<(script|style|template|noscript)\b(?:[^>]*>[\s\S]*?(?:<\/\1\s*>|$)|[^>]*$)/gi;
const tags = /<(meta|link)\b((?:"[^"]*"|'[^']*'|[^"'<>])*)>/gi;
const attributes = /(?<![^\s=/"'<>])([^\s=/"'<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+))/g;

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

export function discover(html, site, previewUrl = sameOrigin) {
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
    .map((url) => previewUrl(url, page))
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
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`HTTP ${response.status}`);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty response');
  try {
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

function mediaUrl(value, hosts) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password && hosts.has(url.hostname)) {
      return url.href;
    }
  } catch {
    // Invalid metadata is not a candidate.
  }
}

function githubRepository(value) {
  const url = new URL(value);
  const match = url.pathname.match(/^\/([a-z\d-]+)\/([a-z\d_.-]+)\/?$/i);
  if (url.origin !== 'https://github.com' || url.username || url.password || url.search || url.hash || !match) {
    throw new Error('Expected a GitHub repository URL such as https://github.com/owner/repo');
  }
  const [, owner, repo] = match;
  return { page: `https://github.com/${owner}/${repo}`, owner };
}

export async function discoverProject({ site, repo }, request = fetch) {
  const github = repo ? githubRepository(repo) : undefined;
  const jobs = [
    ...(site ? [{ group: 'site', run: async () => ({ ...discover(await readHead(site, request), site) }) }] : []),
    ...(github
      ? [
          {
            group: 'GitHub preview',
            run: async () => ({
              githubPreview: discover(await readHead(github.page, request), github.page, (value) => mediaUrl(value, githubArt))
                .preview,
            }),
          },
          {
            group: 'GitHub owner avatar',
            run: async () => {
              const url = `https://api.github.com/users/${github.owner}`;
              const response = await request(url, {
                headers: { accept: 'application/vnd.github+json' },
                redirect: 'error',
                signal: AbortSignal.timeout(10_000),
              });
              if (!response.ok) throw new Error(`HTTP ${response.status}`);
              const raw = await readBytes(response, MAX_HEAD);
              return { githubOwnerAvatar: mediaUrl(JSON.parse(raw.toString()).avatar_url, githubAvatars) };
            },
          },
        ]
      : []),
  ];
  if (!jobs.length) throw new Error('Supply an approved site or a GitHub repository');
  const settled = await Promise.allSettled(jobs.map(({ run }) => run()));
  const result = {};
  const warnings = [];
  settled.forEach((value, i) => {
    if (value.status === 'fulfilled') Object.assign(result, value.value);
    else warnings.push(`${jobs[i].group}: ${value.reason.message}`);
  });
  return { ...result, warnings };
}

async function readBytes(response, limit) {
  if (Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new Error(`Response exceeds ${limit} bytes`);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty response');
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.byteLength;
      if (size > limit) throw new Error(`Response exceeds ${limit} bytes`);
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
}

function imageFormat(data) {
  if (data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' && data.subarray(12, 16).toString() === 'IHDR') {
    return { extension: 'png', width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
  }
  if (data.subarray(0, 3).toString('hex') === 'ffd8ff') return { extension: 'jpg' };
  if (data.subarray(0, 4).toString('hex') === '00000100') return { extension: 'ico' };
  if (data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP') return { extension: 'webp' };
  // NOTE: unlike `nonMetadata`, an unclosed comment here must fail the match (no `<svg` follows), and the
  // tempered token keeps the repeated group linear where a lazy `[\s\S]*?` backtracks across comments.
  if (/^(?:\s|<\?xml[^?]*\?>|<!--(?:(?!-->)[\s\S])*-->)*<svg[\s>]/i.test(data.subarray(0, 4096).toString())) {
    return { extension: 'svg.txt' };
  }
  throw new Error('Response does not contain a supported image');
}

export async function stageProjectMedia(directory, candidates, request = fetch) {
  const sources = ['icon', 'preview', 'githubOwnerAvatar', 'githubPreview'].filter((key) => candidates[key]);
  if (!sources.length) return { files: {}, warnings: [] };
  await mkdir(directory, { recursive: true });
  const result = await Promise.allSettled(sources.map(async (key) => {
    const source = candidates[key];
    const response = await request(source, {
      headers: { accept: 'image/*' },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await readBytes(response, MAX_IMAGE);
    const { extension, ...dimensions } = imageFormat(data);
    const path = join(directory, `${key}.${extension}`);
    await writeFile(path, data, { flag: 'wx' });
    return { source, path, ...dimensions };
  }));
  const files = {};
  const warnings = [];
  result.forEach((value, i) => {
    const key = sources[i];
    if (value.status === 'fulfilled') files[key] = value.value;
    else warnings.push(`${key}: ${value.reason.message}`);
  });
  return { files, warnings };
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { site: { type: 'string' }, repo: { type: 'string' }, stage: { type: 'string' } },
    allowPositionals: true,
  });
  if ((values.site || values.repo || values.stage) && positionals.length !== 1) {
    throw new Error('Use exactly one project slug with --site, --repo or --stage');
  }
  for (const slug of positionals.length ? positionals : Object.keys(projects)) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error(`Invalid project slug: ${slug}`);
    const approved = Object.hasOwn(projects, slug) ? projects[slug] : {};
    const site = values.site ?? approved.site;
    const repo = values.repo ?? approved.repo;
    try {
      const { warnings, ...candidates } = await discoverProject({ site, repo });
      const staged = values.stage ? await stageProjectMedia(values.stage, candidates) : undefined;
      const issues = [...warnings, ...(staged?.warnings ?? [])];
      console.log(JSON.stringify({ slug, site, repo, ...candidates, files: staged?.files, warnings: issues }));
      if (issues.length) process.exitCode = 1;
    } catch (error) {
      process.exitCode = 1;
      console.error(`${slug}: ${error.message}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main().catch((error) => {
    process.exitCode = 1;
    console.error(error.message);
  });
}
