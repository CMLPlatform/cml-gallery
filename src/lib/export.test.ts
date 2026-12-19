import assert from "node:assert/strict";
import { test as it } from "node:test";
import { DEPARTMENTS, entrySchema } from "./entry.ts";
import { entryJsonSchema, toRecord } from "./export.ts";

const data = entrySchema.parse({
  name: "R9lab",
  summary: "Disassembly data.",
  authors: ["Simon van Lierde"],
  department: "Industrial Ecology",
  type: "software",
  links: { repo: "https://github.com/CMLPlatform/r9lab", image: "/images/r9lab.png" },
});

it("a record carries the frontmatter, the detail URL and the web links", () => {
  assert.deepEqual(toRecord({ id: "r9lab", data }, "https://cmlplatform.github.io/cml-gallery/"), {
    id: "r9lab",
    url: "https://cmlplatform.github.io/cml-gallery/projects/r9lab/",
    name: "R9lab",
    summary: "Disassembly data.",
    authors: ["Simon van Lierde"],
    department: "Industrial Ecology",
    type: "software",
    tags: [],
    featured: false,
    links: { repo: "https://github.com/CMLPlatform/r9lab" },
  });
});

it("the JSON Schema describes the input: defaulted fields are optional", () => {
  const schema = entryJsonSchema();
  assert.deepEqual(schema.required, ["name", "summary", "authors", "department", "type"]);
  assert.deepEqual(schema.properties?.department, { type: "string", enum: [...DEPARTMENTS] });
});

it("a proposed listing stays marked in the export", () => {
  const proposal = entrySchema.parse({ ...data, status: "proposal" });
  assert.equal(
    toRecord({ id: "r9lab", data: proposal }, "https://example.org/").status,
    "proposal",
  );
  assert.equal(entrySchema.safeParse({ ...data, status: "approved" }).success, false);
});

it("the JSON Schema and public index carry explicit search aliases", () => {
  const searchAliases = ["product repair"];
  const record = toRecord(
    { id: "r9lab", data: entrySchema.parse({ ...data, searchAliases }) },
    "https://example.org/",
  );
  assert.deepEqual(record.searchAliases, searchAliases);
  assert.partialDeepStrictEqual(entryJsonSchema().properties?.searchAliases, { type: "array" });
});

it("a record keeps related entries and labelled resources when present", () => {
  const fields = {
    related: ["r9cam"],
    resources: [{ label: "R9lab vocabulary", url: "https://example.org/vocabulary" }],
  };
  const record = toRecord(
    { id: "r9lab", data: entrySchema.parse({ ...data, ...fields }) },
    "https://example.org/",
  );
  assert.deepEqual(record.related, fields.related);
  assert.deepEqual(record.resources, fields.resources);
  const { properties } = entryJsonSchema();
  assert.partialDeepStrictEqual(properties?.related, { type: "array" });
  assert.partialDeepStrictEqual(properties?.resources, { type: "array" });
});

it("the JSON Schema rejects the link and alias values the build rejects", () => {
  const { properties } = entryJsonSchema();
  const web = { type: "string", format: "uri", pattern: "^https?://" };
  for (const field of ["repo", "demo", "docs", "paper"]) {
    assert.partialDeepStrictEqual(properties?.links, { properties: { [field]: web } }, field);
  }
  assert.partialDeepStrictEqual(properties?.resources, { items: { properties: { url: web } } });
  assert.partialDeepStrictEqual(properties?.searchAliases, { items: { pattern: "\\S" } });
});

it("the JSON Schema image pattern accepts and rejects the paths the build does", () => {
  const { links } = entryJsonSchema().properties as {
    links: { properties: { image: { pattern: string } } };
  };
  const pattern = new RegExp(links.properties.image.pattern, "u");
  for (const path of [
    "/images/x.png",
    "https://example.org/x.png",
    "//host/x.png",
    "/\\evil.example/x.png",
    "/../x.png",
  ]) {
    assert.equal(
      pattern.test(path),
      entrySchema.safeParse({ ...data, links: { image: path } }).success,
      path,
    );
  }
  assert.ok(pattern.test("/images/x.png"));
});

it("the JSON Schema web link pattern accepts and rejects the URLs the build does", () => {
  const { links } = entryJsonSchema().properties as {
    links: { properties: { repo: { pattern: string } } };
  };
  const pattern = new RegExp(links.properties.repo.pattern, "u");
  for (const url of ["https://example.org/", "http://example.org/", "HTTPS://example.org/", " https://example.org/"]) {
    assert.equal(
      pattern.test(url),
      entrySchema.safeParse({ ...data, links: { repo: url } }).success,
      url,
    );
  }
});
