// Pins the 1.1 file validation, catalog eligibility, route identity and inventory protection rules.
// Not responsible for website rendering or deployment behavior.
// Run by node --test from the specs checkout.
import assert from "node:assert/strict";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CatalogValidator } from "../validator/catalog-validator.js";
import { Findings } from "../validator/diagnostics.js";
import { Inventory } from "../validator/inventory.js";
import { SpecFileValidator } from "../validator/spec-file-validator.js";

const collectionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function appendReviewed(text) {
  return (
    text.replaceAll('status = "draft"', 'status = "reviewed"') +
    `
[[reviews]]
id = "editorial-1"
kind = "editorial"
reviewer = "Independent Editor"
date = "2026-12-28"
result = "pass"
report = "Read the contract, method, checks and cases and found no blocking defect."
independent = true
`
  );
}

function createFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "algspec-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  function inspect(id, version, mutate = null, options = {}) {
    const forPublication = options.forPublication ?? true;
    const source = readFileSync(join(collectionRoot, "entries", id, `${id}-${version}.toml`), "utf8");
    const text = mutate === null ? source : mutate(source);
    const directory = join(root, options.directoryName ?? id);
    mkdirSync(directory, { recursive: true });
    const filePath = join(directory, options.fileName ?? `${id}-${version}.toml`);
    writeFileSync(filePath, text);
    const findings = new Findings();
    const release = SpecFileValidator.validate(filePath, root, findings, forPublication);
    return { release, findings };
  }

  function parse(id, version, mutate = null, options = {}) {
    const outcome = inspect(id, version, mutate, options);
    assert.ok(outcome.release);
    return outcome;
  }

  function writeCatalog(id, json) {
    const directory = join(root, "catalog");
    mkdirSync(directory, { recursive: true });
    writeFileSync(join(directory, `${id}.json`), json);
  }

  return { root, collectionRoot, inspect, parse, writeCatalog };
}

function hasFinding(findings, predicate) {
  return findings.items.some(predicate);
}

test("unmodified example is valid for publication", (t) => {
  const fixture = createFixture(t);
  const { release, findings } = fixture.parse("sliding-argmax-deque", "1.0.1");
  assert.equal(hasFinding(findings, (f) => f.severity === "error" || f.severity === "publication"), false);
  assert.equal(
    Inventory.publicPath(release.identity.id, release.identity.version),
    "/specs/sliding-argmax-deque-1.0.1.toml",
  );
});

test("wrong canonical host is rejected", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll(
      "https://algspec.org/specs/sliding-argmax-deque-1.0.1.toml",
      "http://example.org/specs/sliding-argmax-deque-1.0.1.toml",
    ),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "invalid-canonical-url"), true);
});

test("version change without canonical URL update is rejected", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll('version = "1.0.1"', 'version = "1.0.2"'),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "invalid-canonical-url"), true);
});

test("draft may omit canonical URL offline but not for publication", (t) => {
  const fixture = createFixture(t);
  const remove = (text) =>
    text
      .split("\n")
      .filter((line) => !line.startsWith("canonical_url ="))
      .join("\n");
  const offline = fixture.inspect("sliding-argmax-deque", "1.0.1", remove, { forPublication: false });
  assert.equal(
    hasFinding(offline.findings, (f) => f.severity === "error" && f.code === "missing-canonical-url"),
    false,
  );
  const publication = fixture.inspect("sliding-argmax-deque", "1.0.1", remove, { forPublication: true });
  assert.equal(
    hasFinding(publication.findings, (f) => f.code === "publication-canonical-url-missing"),
    true,
  );
});

test("unknown field is rejected", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll('implementation = "moderate"', 'implementation = "moderate"\nrating = "five stars"'),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "unknown-key"), true);
});

test("deterministic and randomized cannot coexist", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll(
      'properties = ["deterministic", "exact", "online"]',
      'properties = ["deterministic", "randomized", "exact", "online"]',
    ),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "classification-conflict"), true);
});

test("supersession partial needs successor relation", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll('supersession = "unknown"', 'supersession = "partial"'),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "missing-successor"), true);
});

test("measured scenario needs protocol and observations", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll('basis = "analytical"', 'basis = "measured"'),
  );
  assert.equal(
    hasFinding(findings, (f) => f.code === "missing-field" && f.path.includes("protocol")),
    true,
  );
  assert.equal(
    hasFinding(findings, (f) => f.code === "missing-field" && f.path.includes("runs")),
    true,
  );
});

test("judgment scenario forbids observations", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll('basis = "analytical"', 'basis = "judgment"'),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "forbidden-observation"), true);
});

test("reproduced status requires two complete reproduction records", (t) => {
  const fixture = createFixture(t);
  const source = readFileSync(
    join(collectionRoot, "entries", "sliding-argmax-deque", "sliding-argmax-deque-1.0.1.toml"),
    "utf8",
  );
  const reviewed = appendReviewed(source);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", () =>
    reviewed.replaceAll('status = "reviewed"', 'status = "reproduced"'),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "missing-reproduction"), true);
});

test("duplicate JSON key in fixture is rejected", (t) => {
  const fixture = createFixture(t);
  const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replaceAll(
      'input = \'{"x": [5, 5, 1], "k": 2}\'',
      'input = \'{"x": [5, 5, 1], "x": [5], "k": 2}\'',
    ),
  );
  assert.equal(hasFinding(findings, (f) => f.code === "duplicate-json-key"), true);
});

test("local filename mismatch is a warning offline and a publication error", (t) => {
  const fixture = createFixture(t);
  const source = readFileSync(
    join(collectionRoot, "entries", "sliding-argmax-deque", "sliding-argmax-deque-1.0.1.toml"),
    "utf8",
  );
  const directory = join(fixture.root, "renamed");
  mkdirSync(directory, { recursive: true });
  const filePath = join(directory, "notes.toml");
  writeFileSync(filePath, source);

  const offline = new Findings();
  SpecFileValidator.validate(filePath, fixture.root, offline, false);
  assert.equal(
    hasFinding(offline, (f) => f.code === "filename-mismatch" && f.severity === "warning"),
    true,
  );

  const publication = new Findings();
  SpecFileValidator.validate(filePath, fixture.root, publication, true);
  assert.equal(hasFinding(publication, (f) => f.code === "publication-filename-mismatch"), true);
});

test("multi-part spelled-out id and multi-digit version route is intact", (t) => {
  const fixture = createFixture(t);
  const id = "radix-2-fast-fourier-transform";
  const { release } = fixture.parse(
    "sliding-argmax-deque",
    "1.0.1",
    (text) =>
      text
        .replaceAll('id = "sliding-argmax-deque"', `id = "${id}"`)
        .replaceAll('version = "1.0.1"', 'version = "1.10.3"')
        .replaceAll(
          "https://algspec.org/specs/sliding-argmax-deque-1.0.1.toml",
          `https://algspec.org/specs/${id}-1.10.3.toml`,
        ),
    { fileName: `${id}-1.10.3.toml`, directoryName: id },
  );
  assert.equal(release.identity.id, id);
  assert.equal(release.identity.fileName, `${id}-1.10.3.toml`);
});

test("id ending in digits splits at the last hyphen", (t) => {
  const fixture = createFixture(t);
  const id = "fft-2";
  const { release } = fixture.parse(
    "sliding-argmax-deque",
    "1.0.1",
    (text) =>
      text
        .replaceAll('id = "sliding-argmax-deque"', `id = "${id}"`)
        .replaceAll('version = "1.0.1"', 'version = "1.10.3"')
        .replaceAll(
          "https://algspec.org/specs/sliding-argmax-deque-1.0.1.toml",
          `https://algspec.org/specs/${id}-1.10.3.toml`,
        ),
    { fileName: `${id}-1.10.3.toml`, directoryName: id },
  );
  assert.equal(release.identity.id, id);
  assert.equal(release.identity.fileName, `${id}-1.10.3.toml`);
});

test("ids are limited to 64 characters in identity, relations and tags", (t) => {
  const fixture = createFixture(t);
  const id64 = "a".repeat(64);
  const id65 = "a".repeat(65);

  function rename(text, id) {
    return text
      .replaceAll('id = "sliding-argmax-deque"', `id = "${id}"`)
      .replaceAll(
        "https://algspec.org/specs/sliding-argmax-deque-1.0.1.toml",
        `https://algspec.org/specs/${id}-1.0.1.toml`,
      );
  }

  const valid64 = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) => rename(text, id64), {
    fileName: `${id64}-1.0.1.toml`,
    directoryName: id64,
  });
  assert.ok(valid64.release);
  assert.equal(valid64.release.identity.id, id64);
  assert.equal(hasFinding(valid64.findings, (f) => f.code === "invalid-id"), false);

  const invalid65 = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) => rename(text, id65), {
    fileName: `${id65}-1.0.1.toml`,
    directoryName: id65,
  });
  assert.equal(
    hasFinding(invalid65.findings, (f) => f.code === "invalid-id" && f.path === "spec/id"),
    true,
  );

  const longRelation = fixture.inspect(
    "sliding-argmax-deque",
    "1.0.1",
    (text) =>
      text.replace(
        "[assessment]",
        `[[relations]]\nkind = "alternative"\ntarget = "Another method"\nentry = "${id65}"\nreason = "Fixture relation."\n\n[assessment]`,
      ),
    { forPublication: false },
  );
  assert.equal(
    hasFinding(
      longRelation.findings,
      (f) => f.code === "invalid-id" && f.path === "relations/0/entry",
    ),
    true,
  );

  const longTag = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text.replace('tags = ["rolling-window", "time-series"]', `tags = ["${id64}"]`),
  );
  assert.ok(longTag.release);
  assert.equal(hasFinding(longTag.findings, (f) => f.code === "invalid-id"), false);
});

test("publication requires directory to match id", (t) => {
  const fixture = createFixture(t);
  const normal = fixture.inspect("sliding-argmax-deque", "1.0.1", null, { forPublication: true });
  assert.equal(
    hasFinding(normal.findings, (f) => f.code === "publication-directory-mismatch"),
    false,
  );
  const directory = join(fixture.root, "wrong-directory");
  mkdirSync(directory, { recursive: true });
  const filePath = join(directory, "sliding-argmax-deque-1.0.1.toml");
  copyFileSync(
    join(collectionRoot, "entries", "sliding-argmax-deque", "sliding-argmax-deque-1.0.1.toml"),
    filePath,
  );
  const mismatched = new Findings();
  SpecFileValidator.validate(filePath, fixture.root, mismatched, true);
  assert.equal(hasFinding(mismatched, (f) => f.code === "publication-directory-mismatch"), true);
});

test("inventory rejects removed or changed releases and accepts new ones", (t) => {
  const fixture = createFixture(t);
  const { release } = fixture.parse("sliding-argmax-deque", "1.0.1");
  const trusted = new Map([
    [
      "sliding-argmax-deque@1.0.1",
      {
        id: "sliding-argmax-deque",
        version: "1.0.1",
        bytes: release.bytes,
        sha256: release.sha256,
        publicPath: "/specs/sliding-argmax-deque-1.0.1.toml",
        format: "1.1",
      },
    ],
    [
      "sliding-argmax-deque@1.0.0",
      {
        id: "sliding-argmax-deque",
        version: "1.0.0",
        bytes: 1,
        sha256: "00",
        publicPath: "/specs/sliding-argmax-deque-1.0.0.toml",
        format: "1.1",
      },
    ],
  ]);
  const current = new Map([["sliding-argmax-deque@1.0.1", release]]);
  let findings = new Findings();
  Inventory.compare(trusted, current, findings);
  assert.equal(hasFinding(findings, (f) => f.code === "release-removed"), true);
  trusted.delete("sliding-argmax-deque@1.0.0");
  trusted.get("sliding-argmax-deque@1.0.1").sha256 = "a".repeat(64);
  findings = new Findings();
  Inventory.compare(trusted, current, findings);
  assert.equal(hasFinding(findings, (f) => f.code === "release-changed"), true);
});

test("draft cannot be recommended", (t) => {
  const fixture = createFixture(t);
  const { release } = fixture.parse("sliding-argmax-deque", "1.0.1");
  const releases = new Map([["sliding-argmax-deque@1.0.1", release]]);
  fixture.writeCatalog(
    "sliding-argmax-deque",
    '{"id":"sliding-argmax-deque","recommended_version":"1.0.1","preview_version":"1.0.1","notices":[]}\n',
  );
  const findings = new Findings();
  CatalogValidator.validate(fixture.root, releases, findings, true);
  assert.equal(hasFinding(findings, (f) => f.code === "ineligible-recommendation"), true);
});

test("reviewed release can be recommended and withdrawal overrides it", (t) => {
  const fixture = createFixture(t);
  const { release } = fixture.parse("sliding-argmax-deque", "1.0.1", appendReviewed);
  const releases = new Map([["sliding-argmax-deque@1.0.1", release]]);
  fixture.writeCatalog(
    "sliding-argmax-deque",
    '{"id":"sliding-argmax-deque","recommended_version":"1.0.1","preview_version":null,"notices":[]}\n',
  );
  const ok = new Findings();
  const decisions = CatalogValidator.validate(fixture.root, releases, ok, true);
  assert.equal(hasFinding(ok, (f) => f.severity === "error" || f.severity === "publication"), false);
  assert.equal(decisions.get("sliding-argmax-deque").recommendedVersion, "1.0.1");
  assert.equal(CatalogValidator.effectiveStatus(release, decisions), "reviewed");

  fixture.writeCatalog(
    "sliding-argmax-deque",
    '{"id":"sliding-argmax-deque","recommended_version":"1.0.1","preview_version":null,"notices":[{"version":"1.0.1","severity":"withdrawn","date":"2026-12-29","reason":"Fixture defect."}]}\n',
  );
  const withdrawn = new Findings();
  const withdrawnDecisions = CatalogValidator.validate(fixture.root, releases, withdrawn, true);
  assert.equal(hasFinding(withdrawn, (f) => f.code === "ineligible-recommendation"), true);
  assert.equal(CatalogValidator.effectiveStatus(release, withdrawnDecisions), "withdrawn");
  assert.equal(release.identity.status, "reviewed");
});
