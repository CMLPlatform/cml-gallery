import assert from "node:assert/strict";
import { test as it } from "node:test";
import { readableCitation } from "./project-reference.ts";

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
      issued: { "date-parts": [["2026"]] },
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
