export interface SearchRecord {
  name: string;
  search: string;
  searchDetails?: string;
  doi?: string;
  citationDoi?: string;
  paperUrl?: string;
  repositoryUrl?: string;
  searchAliases?: readonly string[];
}

// These words frame a query without helping distinguish the projects.
const stop = new Set(
  "a an and are as at be by can could did do does find for from had has have how i in into is it me my of on or our please should show than that the their them these they this to up use was we were what when where which who will with would you your".split(
    " ",
  ),
);

const doiPrefix = /^doi:\s*/i;
const doiResolver = /^(?:https?:\/\/)?(?:dx\.|www\.)?doi\.org\//i;
const bareDoi = /^10\.\d{4,9}\/\S+$/;
const githubLink = /^(?:https?:\/\/)?(?:www\.)?github\.com(?=[/?#]|$)/i;
const githubRepository = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+\/[\w.-]+)\/?(?:[?#].*)?$/i;
const scheme = /^https?:\/\//i;
const trailingSlash = /\/$/;
const githubCloneSuffix = /\.git$/;

function doiKey(text: string): string | undefined {
  let key = text.replace(doiPrefix, "");
  if (doiResolver.test(key)) {
    try {
      const url = new URL(scheme.test(key) ? key : `https://${key}`);
      key = decodeURIComponent(url.pathname.slice(1));
    } catch {
      return undefined;
    }
  }
  key = key.replace(trailingSlash, "");
  return bareDoi.test(key) ? key.toLowerCase() : undefined;
}

function repositoryKey(url: string | undefined): string | undefined {
  return url?.match(githubRepository)?.[1]?.toLowerCase().replace(githubCloneSuffix, "");
}

function fold(text: string): string {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

export function searchWords(text: string): string {
  return fold(text)
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function topicWords(text: string): string {
  return searchWords(text)
    .replace(/\blife cycle\b/g, "lifecycle")
    .replace(/\blca\b/g, "lifecycle assessment")
    .replace(/\bdatasets\b/g, "dataset")
    .replace(/\bresource guides\b/g, "resource guide");
}

function terms(text: string): string[] {
  return text ? text.split(" ").filter((word) => !stop.has(word)) : [];
}

const raspberryPi = /\braspberry pi\b/g;
const hardwareTerm = "raspberry-pi";

function indexedTerms(text: string): string[] {
  const tokens = terms(text);
  if (text.search(raspberryPi) !== -1) tokens.push(hardwareTerm);
  return tokens;
}

function countTerms(tokens: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}

/** Rank the local catalogue. Candidate subsets reuse the full catalogue's term statistics. */
export function createSearch<T extends SearchRecord>(records: readonly T[]) {
  const frequency = new Map<string, number>();
  let totalLength = 0;
  const index = new Map(
    records.map((record) => {
      const phrase = topicWords(record.search);
      const name = searchWords(record.name);
      const tokens = indexedTerms(phrase);
      const counts = countTerms(tokens);
      const detailsOnly = new Set(
        indexedTerms(topicWords(record.searchDetails ?? "")).filter((token) => !counts.has(token)),
      );
      for (const token of detailsOnly) counts.set(token, 1);
      const length = tokens.length + detailsOnly.size;
      const aliases = new Set(record.searchAliases?.map(topicWords).filter(Boolean));
      for (const token of counts.keys()) frequency.set(token, (frequency.get(token) ?? 0) + 1);
      totalLength += length;
      return [
        record,
        {
          phrase,
          compactName: name.replaceAll(" ", ""),
          paperDoi: record.paperUrl ? doiKey(record.paperUrl) : undefined,
          repository: repositoryKey(record.repositoryUrl),
          aliases,
          counts,
          detailsOnly,
          length,
        },
      ] as const;
    }),
  );
  const average = totalLength / records.length || 1;

  return (query: string, candidates: readonly T[] = records): T[] => {
    const text = query.trim();
    if (!text) return [...candidates];
    const doi = doiKey(text);
    if (doi) {
      const projects: T[] = [];
      const papers: T[] = [];
      for (const record of candidates) {
        if (record.doi?.toLowerCase() === doi || record.citationDoi?.toLowerCase() === doi) {
          projects.push(record);
        } else if (index.get(record)?.paperDoi === doi) {
          papers.push(record);
        }
      }
      return [...projects, ...papers];
    }
    // GitHub file, issue and organization links are not catalogue identifiers.
    if (githubLink.test(text)) {
      const key = repositoryKey(text);
      return key ? candidates.filter((record) => index.get(record)?.repository === key) : [];
    }
    const title = searchWords(text);
    if (!title) return [];
    const phrase = topicWords(text);
    const compact = title.replaceAll(" ", "");
    // Keep standalone terms searchable, but one hardware name is only one clue in a longer request.
    const concepts = phrase.replace(raspberryPi, hardwareTerm);
    const queryTerms = [...new Set(terms(concepts))];
    const last = concepts.slice(concepts.lastIndexOf(" ") + 1);
    // Require more than an incidental mention without demanding an exact sentence.
    const minimum = queryTerms.length <= 1 ? 1 : Math.max(2, Math.ceil(queryTerms.length / 3));
    // Reviewed examples add useful vocabulary, but an incidental phrase in one is weaker evidence.
    const detailsMinimum = Math.max(minimum, Math.ceil(queryTerms.length / 2));
    const ranked = candidates.flatMap((record) => {
      const row = index.get(record);
      if (!row) return [];
      if (row.compactName === compact) return [{ record, tier: 4, score: 0 }];
      // Match aliases as standalone queries so they do not lend unrelated requests evidence.
      if (row.aliases.has(phrase)) return [{ record, tier: 3, score: 0 }];
      if (row.compactName.startsWith(compact)) return [{ record, tier: 2, score: 0 }];
      if (!queryTerms.length) return [];
      if (` ${row.phrase} `.includes(` ${phrase} `)) {
        return [{ record, tier: 1, score: 0 }];
      }

      let hits = 0;
      let coreHits = 0;
      let score = 0;
      const lengthFactor = 1.2 * (0.25 + (0.75 * row.length) / average);
      for (const term of queryTerms) {
        const exact = row.counts.get(term);
        const matches = exact
          ? [term]
          : term === last && term.length >= 3
            ? [...row.counts.keys()].filter((token) => token.startsWith(term))
            : [];
        if (!matches.length) continue;
        hits++;
        if (matches.some((token) => !row.detailsOnly.has(token))) coreHits++;
        let strongest = 0;
        for (const token of matches) {
          // Matches come from this row, and every indexed term contributes to frequency.
          const df = frequency.get(token) as number;
          const tf = row.counts.get(token) as number;
          const idf = Math.log(1 + (records.length - df + 0.5) / (df + 0.5));
          strongest = Math.max(strongest, (idf * tf * 2.2) / (tf + lengthFactor));
        }
        score += exact ? strongest : strongest * 0.5;
      }
      return coreHits >= minimum || hits >= detailsMinimum ? [{ record, tier: 0, score }] : [];
    });
    return ranked.sort((a, b) => b.tier - a.tier || b.score - a.score).map(({ record }) => record);
  };
}
