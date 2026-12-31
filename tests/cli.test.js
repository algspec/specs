// Pins the CLI snapshot export, inventory bootstrap and JSON result contract.
// Not responsible for website rendering or inventory policy against a trusted baseline.
// Run by node --test from the specs checkout.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const collectionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const specsSha = "0123456789abcdef0123456789abcdef01234567";

test("validator CLI writes a schema v2 snapshot with discovery data and matching bootstrap inventory", (t) => {
  const root = mkdtempSync(join(tmpdir(), "algspec-cli-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const snapshotDir = join(root, "snapshot");
  const inventoryPath = join(root, "inventory.json");
  const result = spawnSync(
    process.execPath,
    [
      join(collectionRoot, "validator", "cli.js"),
      "validate",
      collectionRoot,
      "--snapshot",
      snapshotDir,
      "--bootstrap-inventory",
      inventoryPath,
      "--specs-sha",
      specsSha,
      "--website-sha",
      "fedcba9876543210fedcba9876543210fedcba98",
      "--json",
    ],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const payload = JSON.parse(result.stdout);
  assert.equal(payload.ok, true);
  const snapshot = JSON.parse(readFileSync(join(snapshotDir, "snapshot.json"), "utf8"));
  assert.equal(snapshot.schemaVersion, 2);
  assert.match(snapshot.snapshot, /^[0-9a-f]{64}$/);
  assert.ok(snapshot.taxonomy);
  assert.ok(Array.isArray(snapshot.tasks));
  assert.ok(Array.isArray(snapshot.relationships));
  assert.ok(snapshot.reports);
  assert.equal(snapshot.specsCommit, specsSha);
  assert.equal(snapshot.releases.length, payload.releases);
  const release = snapshot.releases.find(
    (entry) => entry.id === "sliding-argmax-deque" && entry.version === "1.0.1",
  );
  assert.ok(release);
  assert.equal(release.tomlPath, "/specs/sliding-argmax-deque-1.0.1.toml");
  assert.equal(release.integerPointers.includes("/parameters/0/min"), true);
  const inventory = JSON.parse(readFileSync(inventoryPath, "utf8"));
  assert.equal(Object.keys(inventory.releases).length, snapshot.releases.length);
  assert.equal(inventory.releases["sliding-argmax-deque@1.0.1"].sha256, release.sha256);
});
