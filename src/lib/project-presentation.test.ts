import assert from "node:assert/strict";
import { test as it } from "node:test";
import { projectDemoLabel, projectDemoUrl, projectRelationship } from "./project-presentation.ts";

it("uses a reviewed demo when available and preserves the listing fallback otherwise", () => {
  const fallback = "https://example.net/demo";
  assert.equal(projectDemoLabel("r9lab", "R9lab"), "Browse teardown records");
  assert.equal(projectDemoUrl("r9lab", fallback), "https://app.r9lab.io/products");
  assert.equal(projectDemoLabel("example", "Example project"), "Open Example project");
  assert.equal(projectDemoUrl("example", fallback), fallback);
  assert.equal(projectDemoUrl("example", undefined), undefined);
});

it("describes project relationships in the direction the reader follows", () => {
  assert.ok(projectRelationship("r9lab", "r9cam")?.includes("Photograph parts"));
  assert.ok(projectRelationship("r9cam", "r9lab")?.includes("Record what each part is made of"));
  assert.equal(projectRelationship("r9lab", "ramascene"), undefined);
});
