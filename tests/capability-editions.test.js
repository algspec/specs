// Pins the published capability references and their local links for the specs test suite.
// The validator checks the working taxonomy independently of these documentation artifacts.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const editions = readdirSync(new URL("../capabilities/", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== "latest")
  .map((entry) => entry.name);
const reference = "AlgSpec-Capabilities-1.0.0.md";

test("capability edition — current registry — matches the working registry byte for byte", () => {
  const working = read("../taxonomy/capabilities.json");
  const { version } = JSON.parse(working);
  assert.ok(editions.includes(version));
  assert.equal(read(`../capabilities/${version}/capabilities.json`), working);
});

for (const version of editions) {
  test(`capability edition — ${version} — documents each registered key once and links its JSON`, () => {
    const root = `../capabilities/${version}/`;
    const document = read(root + `AlgSpec-Capabilities-${version}.md`);
    const registry = JSON.parse(read(root + "capabilities.json"));
    const rows = [...document.matchAll(/^\| `(\w+)` \| .+? \| (.+) \|$/gm)];
    assert.match(version, /^\d+\.\d+\.\d+$/);
    assert.equal(registry.version, version);
    assert.ok(document.includes("](capabilities.json)"));
    assert.deepEqual(
      rows.map(([, key, definition]) => [key, definition]).sort(),
      registry.capabilities.map(({ key, definition }) => [key, definition]).sort(),
    );
  });
}

for (const edition of ["1.2", "1.3", "1.4"]) {
  test(`format ${edition} — capability baseline — links the shared edition`, () => {
    assert.ok(editions.includes("1.0.0"));
    const standard = read(`../formats/${edition}/Algorithm-Specification-${edition}.md`);
    assert.ok(standard.includes(`](../../capabilities/1.0.0/${reference})`));
    assert.ok(standard.includes("](../../capabilities/1.0.0/capabilities.json)"));
  });
}
