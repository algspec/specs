// Pins the distinction between current authoring guidance and the exact format URLs in templates.
// Website verification resolves public fragments against the rendered editions.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parse } from "smol-toml";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

for (const path of ["CONTRIBUTING.md", "templates/README.md"]) {
  test(`${path} — links authors to both selected references`, () => {
    const guide = read(path);
    assert.match(guide, /\]\(https:\/\/algspec\.org\/formats\/latest\/(?:#[\w-]+)?\)/);
    assert.match(guide, /\]\(https:\/\/algspec\.org\/capabilities\/latest\/\)/);
  });
}

for (const path of ["templates/starter.toml", "templates/example.toml"]) {
  test(`${path} — format URL identifies the declared edition`, () => {
    const { spec } = parse(read(path));
    assert.match(spec.format, /^\d+\.\d+$/);
    assert.equal(spec.format_url, `https://algspec.org/formats/${spec.format}/`);
  });
}

test("registry maintenance link — heading exists in the selected Markdown", () => {
  const reference = "capabilities/latest/AlgSpec-Capabilities.md";
  assert.ok(read("README.md").includes(`](${reference}#maintaining-the-registry)`));
  assert.match(read(reference), /^## Maintaining the registry\s*$/m);
});
