// Pins the explicit stable-edition selections used by specs CI.
// Public URL mapping belongs to the website build.
import assert from "node:assert/strict";
import { lstatSync, readlinkSync } from "node:fs";
import test from "node:test";

function selectedEdition(alias, pattern) {
  const link = new URL(`../${alias}`, import.meta.url);
  const target = readlinkSync(link);
  const match = pattern.exec(target);
  assert.ok(match, `${alias} must link directly to a matching edition, got ${target}`);
  const file = new URL(target, link);
  assert.ok(lstatSync(new URL(".", link)).isDirectory());
  assert.ok(lstatSync(new URL(".", file)).isDirectory());
  assert.ok(lstatSync(file).isFile(), `${alias} must resolve to a regular file`);
  return match[1];
}

test("latest format — selects a matching versioned standard", () => {
  selectedEdition(
    "formats/latest/Algorithm-Specification.md",
    /^\.\.\/(\d+\.\d+)\/Algorithm-Specification-\1\.md$/,
  );
});

test("latest capabilities — reference and registry select the same edition", () => {
  const document = selectedEdition(
    "capabilities/latest/AlgSpec-Capabilities.md",
    /^\.\.\/(\d+\.\d+\.\d+)\/AlgSpec-Capabilities-\1\.md$/,
  );
  const registry = selectedEdition(
    "capabilities/latest/capabilities.json",
    /^\.\.\/(\d+\.\d+\.\d+)\/capabilities\.json$/,
  );
  assert.equal(document, registry);
});
