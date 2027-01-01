// Pins the idempotent Algorithm Specification 1.3 metadata migration utility.
// Not responsible for validating the migrated output; validator tests cover format rules.
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { migrateCollection } from "../scripts/migrate-format-1.3.mjs";

const collectionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = join(
  collectionRoot,
  "entries",
  "sliding-argmax-deque",
  "sliding-argmax-deque-1.0.2.toml",
);

function createFixture(t, mutateSource = null) {
  const root = mkdtempSync(join(tmpdir(), "algspec-migration-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const id = "sliding-argmax-deque";
  mkdirSync(join(root, "entries", id), { recursive: true });
  mkdirSync(join(root, "catalog"), { recursive: true });
  const source = readFileSync(sourcePath, "utf8");
  const text = mutateSource === null ? source : mutateSource(source);
  writeFileSync(join(root, "entries", id, `${id}-1.0.2.toml`), text);
  writeFileSync(
    join(root, "catalog", `${id}.json`),
    `${JSON.stringify(
      {
        id,
        recommended_version: null,
        preview_version: "1.0.2",
        notices: [],
      },
      null,
      2,
    )}\n`,
  );
  return { root, id, sourceText: text };
}

const expectedChange =
  "Migrated to Algorithm Specification 1.3. Updated publication status and added independent AI and human review date fields. No changes to algorithm behavior.";

test("1.3 migration creates one PATCH release and reruns idempotently", (t) => {
  const fixture = createFixture(t);
  const first = migrateCollection(fixture.root, { date: "2026-12-31" });
  assert.deepEqual(first.errors, []);
  assert.deepEqual(
    first.migrated.map((item) => [item.id, item.from, item.to]),
    [["sliding-argmax-deque", "1.0.2", "1.0.3"]],
  );
  const directory = join(fixture.root, "entries", fixture.id);
  assert.deepEqual(readdirSync(directory).sort(), [
    "sliding-argmax-deque-1.0.2.toml",
    "sliding-argmax-deque-1.0.3.toml",
  ]);
  assert.equal(
    readFileSync(join(directory, "sliding-argmax-deque-1.0.2.toml"), "utf8"),
    fixture.sourceText,
  );
  const migratedPath = join(directory, "sliding-argmax-deque-1.0.3.toml");
  const migrated = readFileSync(migratedPath, "utf8");
  for (const line of [
    'format = "1.3"',
    'format_url = "https://algspec.org/formats/1.3/"',
    'version = "1.0.3"',
    'canonical_url = "https://algspec.org/specs/sliding-argmax-deque-1.0.3.toml"',
    'status = "published"',
    'independent_ai_review = ""',
    'human_review = ""',
    'updated = "2026-12-31"',
    `change = ${JSON.stringify(expectedChange)}`,
  ]) {
    assert.ok(migrated.includes(line), `missing ${line}`);
  }
  const catalog = JSON.parse(
    readFileSync(join(fixture.root, "catalog", `${fixture.id}.json`), "utf8"),
  );
  assert.equal(catalog.recommended_version, "1.0.3");
  assert.equal(catalog.preview_version, null);

  const second = migrateCollection(fixture.root, { date: "2027-01-01" });
  assert.deepEqual(second.migrated, []);
  assert.deepEqual(second.errors, []);
  assert.equal(second.skipped.length, 1);
  assert.equal(second.skipped[0].reason, "already format 1.3");
  assert.equal(readFileSync(migratedPath, "utf8"), migrated);
  assert.deepEqual(readdirSync(directory).sort(), [
    "sliding-argmax-deque-1.0.2.toml",
    "sliding-argmax-deque-1.0.3.toml",
  ]);
});

test("1.3 migration preserves a withdrawn current release", (t) => {
  const fixture = createFixture(t, (source) =>
    source
      .replace('status = "draft"', 'status = "withdrawn"')
      .replace(
        'origin = "Derived from the observation that a later, strictly larger sample outlasts every earlier sample it dominates."',
        'origin = "Derived from the observation that a later, strictly larger sample outlasts every earlier sample it dominates."\nwithdrawal = "Fixture withdrawal."',
      ),
  );
  const result = migrateCollection(fixture.root, { date: "2026-12-31" });
  assert.deepEqual(result.migrated, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.skipped.length, 1);
  assert.equal(result.skipped[0].reason, "current release withdrawn");
  assert.deepEqual(readdirSync(join(fixture.root, "entries", fixture.id)), [
    "sliding-argmax-deque-1.0.2.toml",
  ]);
  const catalog = JSON.parse(
    readFileSync(join(fixture.root, "catalog", `${fixture.id}.json`), "utf8"),
  );
  assert.equal(catalog.recommended_version, null);
  assert.equal(catalog.preview_version, "1.0.2");
});
