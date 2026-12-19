import assert from "node:assert/strict";
import { test as it } from "node:test";
import { createSearch } from "./search.ts";

const mentions = {
  name: "Field guide",
  search: "field guide describes RaMa-Scene Explorer and compares water and soil datasets",
};
const base = {
  name: "RaMa-Scene",
  search: "rama-scene quantify environmental effects of industrial activity.",
};
const explorer = {
  name: "RaMa-Scene Explorer",
  search:
    "rama-scene explorer browse published scenarios on an interactive globe. Noémie Métayer environmental input-output",
};
const water = {
  name: "Water monitoring",
  search: "water monitoring measure nitrate, chromium, and flow in rivers",
};
const soil = {
  name: "Soil study",
  search: "soil study measure nitrate in soil and test controls",
};

const records = [mentions, base, water, soil, explorer];
const search = createSearch(records);

it("ranks normalized project names ahead of mentions and longer names", () => {
  for (const query of ["RaMa-Scene Explorer", "  RAMASCENE    explorer  ", "rama scene explorer"]) {
    assert.equal(search(query)[0], explorer, query);
  }
  assert.equal(search("rama-scene")[0], base);
  assert.equal(search("ramascene")[0], base);
});

it("preserves author and topic phrases including punctuation and diacritics", () => {
  assert.deepEqual(search("noemie metayer"), [explorer]);
  assert.deepEqual(search("input output"), [explorer]);
});

it("requires lexical overlap for longer queries and scores more distinctive matches first", () => {
  assert.deepEqual(search("how do we measure chromium nitrate"), [water, soil]);
  assert.deepEqual(search("rivers chromium nitrate"), [water]);
  assert.deepEqual(search("forecast ocean warming in rivers"), []);
  assert.equal(search("where to measure nitrate chromium in contaminated water bodies")[0], water);
});

it("supports the final unfinished word without accepting one incidental match", () => {
  assert.deepEqual(search("nitrate chrom"), [water]);
  assert.deepEqual(search("national energy prices chromium"), []);
});

it("matches whole normalized words without losing the final unfinished word", () => {
  const trade = { name: "Trade tables", search: "estimate emissions from imported goods" };
  const rank = createSearch([trade]);
  for (const query of ["emissions", "emission", "emissions from imp", "Émissions-from-imported"]) {
    assert.deepEqual(rank(query), [trade], query);
  }
  for (const query of ["missions", "emissions from ported", "ported goods", "goods missions"]) {
    assert.deepEqual(rank(query), [], query);
  }
});

it("keeps reference identity, candidate boundaries, and browse ordering", () => {
  assert.deepEqual(search(" "), records);
  assert.equal(search("soil")[0], soil);
  assert.deepEqual(search("ramascene", [mentions, water]), []);
  assert.deepEqual(search("measure nitrate", [{ ...soil }, soil]), [soil]);
  assert.deepEqual(search("", [water, base]), [water, base]);
  assert.deepEqual(createSearch([])("water"), []);
  assert.deepEqual(search("!?"), []);
  assert.deepEqual(search("to"), []);
});

it("matches life cycle and lifecycle terminology without changing the exact name tier", () => {
  const activity = {
    name: "Activity Browser",
    search: "activity browser runs life cycle assessments",
  };
  const atlas = { name: "Pesticide Atlas", search: "concentrations in surface water" };
  const rank = createSearch([atlas, activity]);
  for (const query of ["life-cycle assessment", "lifecycle assessment", "LCA"]) {
    assert.deepEqual(rank(query), [activity]);
  }
});

it("resolves a known DOI without ranking description matches or bypassing facets", () => {
  const cited = { ...base, doi: "10.9999/demo", citationDoi: "10.9999/release" };
  const duplicate = { ...mentions, doi: "10.9999/demo" };
  const rank = createSearch([water, cited, duplicate]);
  for (const q of [
    "10.9999/DEMO",
    "doi: 10.9999/demo",
    "https://doi.org/10.9999%2Fdemo" + "?ref=example#summary",
  ]) {
    assert.deepEqual(rank(q), [cited, duplicate]);
    assert.deepEqual(rank(q, [water, duplicate]), [duplicate]);
    assert.deepEqual(rank(q, [water]), []);
  }
  assert.deepEqual(rank("https://doi.org/10.9999/RELEASE"), [cited]);
  assert.deepEqual(rank("10.9999/release", [duplicate]), []);
  assert.deepEqual(rank("10.9999/missing"), []);
});

it("finds linked paper DOIs after project or release DOIs and within the facet candidates", () => {
  const paperUrl = "https://doi.org/10.9999/study" + "?ref=example";
  const method = { ...base, paperUrl };
  const duplicate = { ...water, paperUrl };
  const cited = { ...explorer, citationDoi: "10.9999/study", paperUrl };
  const publishers = { ...soil, paperUrl: "https://example.org/article/10.9999/study" };
  const rank = createSearch([method, duplicate, cited, publishers]);
  for (const query of ["10.9999/STUDY", "DOI: 10.9999/study", "https://doi.org/10.9999%2Fstudy"]) {
    assert.deepEqual(rank(query), [cited, method, duplicate], query);
    assert.deepEqual(rank(query, [publishers, duplicate]), [duplicate], query);
    assert.deepEqual(rank(query, [publishers]), [], query);
  }
  assert.deepEqual(rank("10.9999/unknown"), []);
});

it("finds only exact GitHub repository URLs and does not widen the candidate set", () => {
  const project = {
    ...base,
    search: "ra ma scene release notes",
    repositoryUrl: "https://github.com/example-team/rama-scene",
  };
  const rank = createSearch([explorer, project]);
  for (const query of [
    "https://github.com/example-team/rama-scene",
    "  HTTPS://GITHUB.COM/Example-Team/RaMa-Scene/?tab=readme#top  ",
    "http://github.com/example-team/rama-scene/",
    "https://github.com/example-team/rama-scene.git",
    "HTTPS://GITHUB.COM/Example-Team/RaMa-Scene.GIT/",
  ]) {
    assert.deepEqual(rank(query), [project], query);
    assert.deepEqual(rank(query, [explorer]), [], query);
  }
  for (const query of [
    "https://github.com/example-team/rama-scene/issues",
    "https://github.com/example-team/rama-scene.git/issues",
    "https://github.com/example-team/rama-scene/tree/main#release-notes",
    "https://github.com/another-team/rama-scene",
  ]) {
    assert.deepEqual(rank(query), [], query);
  }
});

it("uses explicit aliases only for the whole query and still prefers an exact title", () => {
  const hub = {
    name: "AI4IE Resource Hub",
    search: "AI methods for studying environmental impacts",
    searchAliases: ["machine learning", "AI4IE", "café d’IA"],
  };
  const methods = {
    name: "Machine learning",
    search: "a project called machine learning",
  };
  const course = { name: "Machine learning course", search: "teaching material" };
  const rank = createSearch([course, hub, methods, water]);
  assert.deepEqual(rank(" MACHINE-LEARNING "), [methods, hub, course]);
  assert.deepEqual(rank("Machine learning", [hub, water]), [hub]);
  assert.deepEqual(rank("cafe d'IA"), [hub]);
  assert.deepEqual(rank("grade student exams with machine learning", [hub, water]), []);
  assert.deepEqual(rank("machine learning", [water]), []);
});

it("finds displayed kinds and worked examples without admitting incidental evidence matches", () => {
  const teardown = {
    name: "Teardown log",
    search: "record how products come apart",
    searchDetails:
      "software, materials and weight of the cooling fan and copper heatsink inside a laptop",
  };
  const dataset = {
    name: "Trade tables",
    search: "economic flows between countries",
    searchDetails: "dataset",
  };
  const guide = {
    name: "Methods hub",
    search: "environmental impacts methods reading list",
    searchDetails: "resource guide, tabular machine learning has the most links",
    searchAliases: ["machine learning"],
  };
  const rank = createSearch([dataset, teardown, guide]);
  for (const [query, expected] of [
    ["materials", teardown],
    ["laptop", teardown],
    ["copper heatsink weight", teardown],
    ["dataset", dataset],
    ["datasets", dataset],
    ["resource guide", guide],
    ["resource guides", guide],
    ["map of tabular machine learning methods", guide],
    ["machine learning", guide],
  ] as const) {
    assert.deepEqual(rank(query), [expected], query);
  }
  assert.deepEqual(rank("grade student exams with machine learning"), []);
  assert.deepEqual(rank("buy replacement battery for laptop"), []);
  assert.deepEqual(rank("laptop", [dataset]), []);
  assert.deepEqual(rank("trade tables"), [dataset]);
});

it("does not rank a record just because it repeats a generic request verb", () => {
  const gallery = { name: "Gallery", search: "find data and tools" };
  const trade = { name: "Trade tables", search: "economic flows along supply chains" };
  const rank = createSearch([gallery, trade]);
  assert.deepEqual(rank("find data to trace a supply chain"), [trade]);
});

it("does not count the two words of a hardware name as independent matches", () => {
  const camera = {
    name: "Teardown camera",
    search: "take teardown photos automatically with a camera connected to a Raspberry Pi 4 or 5",
  };
  const rank = createSearch([camera]);
  for (const query of ["Pi", "raspberry", "Raspberry-Pi", "Raspberry Pi camera", "Raspberry Pi 4"]) {
    assert.deepEqual(rank(query), [camera], query);
  }
  assert.deepEqual(rank("carbon dioxide sensors I can connect to a Raspberry Pi"), []);
});

it("recovers from a malformed escape in a pasted DOI resolver link", () => {
  const record = { name: "Example tool", search: "research software", doi: "10.1234/tool" };
  const rank = createSearch([record]);
  assert.deepEqual(rank("https://doi.org/10.1234/%E0%A4%A"), []);
  assert.deepEqual(rank("https://doi.org/10.1234/%74ool"), [record]);
});

it("finds a record from every pasted form of its DOI and GitHub link", () => {
  const record = {
    name: "Example tool",
    search: "research software",
    doi: "10.9999/zenodo.1234567",
    repositoryUrl: "https://github.com/example-team/example-tool",
  };
  const rank = createSearch([water, record]);
  for (const query of [
    "10.9999/zenodo.1234567",
    "10.9999/zenodo.1234567/",
    "doi:10.9999/zenodo.1234567",
    "https://doi.org/10.9999/zenodo.1234567",
    "https://doi.org/10.9999/zenodo.1234567/",
    "http://dx.doi.org/10.9999/zenodo.1234567",
    "https://www.doi.org/10.9999/zenodo.1234567",
    "doi.org/10.9999/zenodo.1234567",
    "doi.org/10.9999/zenodo.1234567/",
    "www.doi.org/10.9999/zenodo.1234567",
    "dx.doi.org/10.9999/zenodo.1234567",
    "https://github.com/example-team/example-tool",
    "https://www.github.com/example-team/example-tool",
    "github.com/example-team/example-tool",
    "github.com/example-team/example-tool/",
    "www.github.com/example-team/example-tool",
  ]) {
    assert.deepEqual(rank(query), [record], query);
  }
  for (const query of ["github.com/example-team/example-tool/issues", "github.com/example-team"]) {
    assert.deepEqual(rank(query), [], query);
  }
});
