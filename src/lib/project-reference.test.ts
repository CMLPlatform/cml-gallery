import assert from "node:assert/strict";
import { test as it } from "node:test";
import { projectReuseNote, readableCitation } from "./project-reference.ts";

it("formats CSL names, year, version, and publisher for the record", () => {
  assert.deepEqual(
    readableCitation({
      title: " River monitoring toolkit ",
      author: [{ given: " Noémie ", family: "Métayer" }, { literal: "River Survey Consortium" }],
      issued: { "date-parts": [[2026, 3, 27]] },
      version: " 1.0 ",
      publisher: " Example Research Archive ",
    }),
    {
      title: "River monitoring toolkit",
      people: ["Noémie Métayer", "River Survey Consortium"],
      year: 2026,
      version: "1.0",
      publisher: "Example Research Archive",
    },
  );
});

it("keeps usable fields without inventing missing citation details", () => {
  assert.deepEqual(
    readableCitation({
      title: "Water observations",
      author: [null, "Unknown", {}, { family: "Métayer" }],
      issued: { "date-parts": [["2026 spring"]] },
      version: null,
      publisher: " ",
    }),
    {
      title: "Water observations",
      people: ["Métayer"],
      year: undefined,
      version: undefined,
      publisher: undefined,
    },
  );
});

it("does not render a citation without a title", () => {
  for (const snapshot of [undefined, {}, { title: " " }, { title: 42 }]) {
    assert.equal(readableCitation(snapshot), undefined);
  }
});

it("distinguishes known software and dataset reuse terms", () => {
  const note = projectReuseNote("r9lab");
  assert.ok(note?.includes("DOI identifies the AGPL-licensed software"));
  assert.ok(note?.includes("plans to release the dataset under CC BY 4.0"));
  assert.equal(projectReuseNote("unreviewed-project"), undefined);
});


it("displays a title when provider author and date fields are missing", () => {
  const reference = readableCitation({ title: "Water observations" });
  assert.deepEqual(reference?.people, []);
  assert.equal(reference?.year, undefined);
});

it("reads a CSL year given as a four-digit string", () => {
  for (const [year, expected] of [
    ["2024", 2024],
    ["24", undefined],
    [" 2024", undefined],
  ] as const) {
    assert.equal(
      readableCitation({ title: "Water observations", issued: { "date-parts": [[year]] } })?.year,
      expected,
      year,
    );
  }
});
