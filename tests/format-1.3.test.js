// Pins the Algorithm Specification 1.3 file schema, validation dates, status vocabulary and recommendation rules.
// Not responsible for website rendering or deployment behavior.
// Run by node --test from the specs checkout.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CatalogValidator } from "../validator/catalog-validator.js";
import { Findings } from "../validator/diagnostics.js";
import { SpecFileValidator } from "../validator/spec-file-validator.js";

const collectionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const example = readFileSync(join(collectionRoot, "templates", "example.toml"), "utf8");

function createFixture(t, options = {}) {
  const root = mkdtempSync(join(tmpdir(), "algspec-1-3-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(join(collectionRoot, "taxonomy"), join(root, "taxonomy"), { recursive: true });
  const id = options.id ?? "sliding-argmax-deque";
  const version = options.version ?? "1.0.0";

  function inspect(mutate = null, inspectOptions = {}) {
    const forPublication = inspectOptions.forPublication ?? true;
    const source = readFileSync(join(collectionRoot, "templates", "example.toml"), "utf8")
      .replace('format = "1.4"', 'format = "1.3"')
      .replace("formats/1.4/", "formats/1.3/");
    const text = mutate === null ? source : mutate(source);
    const directory = join(root, options.directoryName ?? id);
    mkdirSync(directory, { recursive: true });
    const filePath = join(directory, inspectOptions.fileName ?? `${id}-${version}.toml`);
    writeFileSync(filePath, text);
    const findings = new Findings();
    const release = SpecFileValidator.validate(filePath, root, findings, forPublication);
    return { release, findings };
  }

  function parse(mutate = null, inspectOptions = {}) {
    const outcome = inspect(mutate, inspectOptions);
    assert.ok(outcome.release, JSON.stringify(outcome.findings.items));
    return outcome;
  }

  return { root, id, version, inspect, parse };
}

function hasFinding(findings, predicate) {
  return findings.items.some(predicate);
}

function hasCode(findings, code, severity = "error") {
  return hasFinding(findings, (finding) => finding.code === code && finding.severity === severity);
}

function noBlocking(findings) {
  return !hasFinding(
    findings,
    (finding) => finding.severity === "error" || finding.severity === "publication",
  );
}

test("complete 1.3 template is valid for publication with blank validation dates", (t) => {
  const fixture = createFixture(t);
  const { release, findings } = fixture.parse();
  assert.equal(noBlocking(findings), true, JSON.stringify(findings.items, null, 2));
  assert.equal(release.identity.format, "1.3");
  assert.equal(release.identity.status, "draft");
  assert.equal(release.raw.spec.independent_ai_review, "");
  assert.equal(release.raw.spec.human_review, "");
});

test("1.3 status vocabulary accepts draft, published and withdrawn only", (t) => {
  const fixture = createFixture(t);
  for (const status of ["reviewed", "reproduced"]) {
    const { findings } = fixture.inspect((text) =>
      text.replace('status = "draft"', `status = "${status}"`),
    );
    assert.equal(hasCode(findings, "invalid-enum"), true, status);
  }
  const published = fixture.inspect((text) =>
    text.replace('status = "draft"', 'status = "published"'),
  );
  assert.equal(noBlocking(published.findings), true, JSON.stringify(published.findings.items));
  const withdrawn = fixture.inspect((text) =>
    text
      .replace('status = "draft"', 'status = "withdrawn"')
      .replace(
        'origin = "Illustrative derivation from the dominance argument in method.correctness."',
        'origin = "Illustrative derivation from the dominance argument in method.correctness."\nwithdrawal = "Test withdrawal."',
      ),
  );
  assert.equal(noBlocking(withdrawn.findings), true, JSON.stringify(withdrawn.findings.items));
  const missingWithdrawal = fixture.inspect((text) =>
    text.replace('status = "draft"', 'status = "withdrawn"'),
  );
  assert.equal(hasCode(missingWithdrawal.findings, "missing-field"), true);
});

test("1.3 requires both validation date keys and enforces blank or YYYY-MM-DD dates", (t) => {
  const fixture = createFixture(t);
  for (const key of ["independent_ai_review", "human_review"]) {
    const missing = fixture.inspect((text) =>
      text.replace(new RegExp(`^${key} = .*\\n`, "m"), ""),
    );
    assert.equal(hasCode(missing.findings, "missing-field"), true, key);
    const empty = fixture.inspect((text) =>
      text.replace(new RegExp(`^${key} = .*$`, "m"), `${key} = ""`),
    );
    assert.equal(noBlocking(empty.findings), true, key);
    const valid = fixture.inspect((text) =>
      text.replace(new RegExp(`^${key} = .*$`, "m"), `${key} = "2026-12-30"`),
    );
    assert.equal(noBlocking(valid.findings), true, key);
    for (const bad of [
      '"2026-1-09"',
      '"20260109"',
      '"01/09/2026"',
      '"2026-01-09T00:00:00Z"',
      '"2026-02-29"',
      "2026-12-30",
    ]) {
      const invalid = fixture.inspect((text) =>
        text.replace(new RegExp(`^${key} = .*$`, "m"), `${key} = ${bad}`),
      );
      assert.equal(
        hasCode(invalid.findings, "invalid-date") || hasCode(invalid.findings, "invalid-type"),
        true,
        `${key} ${bad}`,
      );
    }
    const future = fixture.inspect((text) =>
      text.replace(new RegExp(`^${key} = .*$`, "m"), `${key} = "2027-01-01"`),
    );
    assert.equal(hasCode(future.findings, "date-order"), true, key);
  }
});

test("1.3 reviews are optional for every status", (t) => {
  const fixture = createFixture(t);
  const published = fixture.inspect((text) =>
    text.replace('status = "draft"', 'status = "published"'),
  );
  assert.equal(noBlocking(published.findings), true, JSON.stringify(published.findings.items));
  const withReview = fixture.inspect(
    (text) =>
      text.replace('status = "draft"', 'status = "published"') +
      `\n[[reviews]]
id = "reproduction-one"
kind = "reproduction"
reviewer = "Independent Implementer"
date = "2026-12-30"
result = "pass"
report = "Reproduced the complete release independently."
independent = true
implementation = "implementation-one"
language = "Rust"
checks = ["reference", "inspection"]
`,
  );
  assert.equal(noBlocking(withReview.findings), true, JSON.stringify(withReview.findings.items));
});

test("1.3 closed schema rejects a separate reproduction date field", (t) => {
  const fixture = createFixture(t);
  const withReproductionDate = fixture.inspect((text) =>
    text.replace(
      'independent_ai_review = ""',
      'independent_ai_review = ""\nindependent_reproduction = "2026-12-30"',
    ),
  );
  assert.equal(hasCode(withReproductionDate.findings, "unknown-key"), true);
  const publishedBlank = fixture.inspect((text) =>
    text.replace('status = "draft"', 'status = "published"'),
  );
  assert.equal(noBlocking(publishedBlank.findings), true, JSON.stringify(publishedBlank.findings.items));
});

test("1.3 format dispatch and URL rules reject other editions", (t) => {
  const fixture = createFixture(t);
  const unsupported = fixture.inspect((text) => text.replace('format = "1.3"', 'format = "9.9"'));
  assert.equal(hasCode(unsupported.findings, "unsupported-format"), true);
  const numeric = fixture.inspect((text) => text.replace('format = "1.3"', "format = 1.3"));
  assert.equal(hasCode(numeric.findings, "invalid-type"), true);
  const oldUrl = fixture.inspect((text) => text.replace("formats/1.3/", "formats/1.2/"));
  assert.equal(hasCode(oldUrl.findings, "invalid-format-url"), true);
  const missingCanonical = fixture.inspect((text) =>
    text
      .replace('status = "draft"', 'status = "published"')
      .replace(/^canonical_url = .*\n/m, ""),
  );
  assert.equal(hasCode(missingCanonical.findings, "missing-canonical-url"), true);
});

test("1.3 catalog recommends only published releases and withdrawal overrides selection", (t) => {
  const fixture = createFixture(t);
  mkdirSync(join(fixture.root, "catalog"), { recursive: true });
  const writeCatalog = (notices = []) =>
    writeFileSync(
      join(fixture.root, "catalog", `${fixture.id}.json`),
      `${JSON.stringify({
        id: fixture.id,
        recommended_version: fixture.version,
        preview_version: null,
        notices,
      })}\n`,
    );

  const draft = fixture.parse();
  writeCatalog();
  const draftFindings = new Findings();
  CatalogValidator.validate(
    fixture.root,
    new Map([[`${fixture.id}@${fixture.version}`, draft.release]]),
    draftFindings,
    true,
  );
  assert.equal(hasCode(draftFindings, "ineligible-recommendation", "publication"), true);

  const published = fixture.parse((text) =>
    text.replace('status = "draft"', 'status = "published"'),
  );
  const publishedFindings = new Findings();
  CatalogValidator.validate(
    fixture.root,
    new Map([[`${fixture.id}@${fixture.version}`, published.release]]),
    publishedFindings,
    true,
  );
  assert.equal(
    noBlocking(publishedFindings),
    true,
    JSON.stringify(publishedFindings.items, null, 2),
  );

  writeCatalog([
    {
      version: fixture.version,
      severity: "withdrawn",
      date: "2026-12-30",
      reason: "Fixture withdrawal.",
    },
  ]);
  const withdrawnFindings = new Findings();
  CatalogValidator.validate(
    fixture.root,
    new Map([[`${fixture.id}@${fixture.version}`, published.release]]),
    withdrawnFindings,
    true,
  );
  assert.equal(hasCode(withdrawnFindings, "ineligible-recommendation", "publication"), true);
});

test("1.3 template fixture remains valid with blank validation dates", (t) => {
  const fixture = createFixture(t);
  const { release, findings } = fixture.parse();
  assert.equal(noBlocking(findings), true, JSON.stringify(findings.items, null, 2));
  assert.equal(release.identity.format, "1.3");
  assert.match(example, /independent_ai_review = ""/);
  assert.match(example, /human_review = ""/);
});
