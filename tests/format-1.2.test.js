// Pins the Algorithm Specification 1.2 file schema, discovery, capabilities, relations and review rules.
// Not responsible for website rendering or deployment behavior.
// Run by node --test from the specs checkout.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { CatalogValidator } from "../validator/catalog-validator.js";
import { Findings } from "../validator/diagnostics.js";
import { SpecFileValidator } from "../validator/spec-file-validator.js";

const collectionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function createFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "algspec-1-2-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));

  function inspect(id, version, mutate = null, options = {}) {
    const forPublication = options.forPublication ?? true;
    const source = readFileSync(
      join(collectionRoot, "entries", id, `${id}-${version}.toml`),
      "utf8",
    );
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
    assert.ok(outcome.release, JSON.stringify(outcome.findings.items));
    return outcome;
  }

  return { root, inspect, parse };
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

function insertBefore(text, marker, addition) {
  assert.ok(text.includes(marker), `Missing marker ${marker}`);
  return text.replace(marker, `${addition}\n${marker}`);
}

test("complete 1.2 example is valid for publication", (t) => {
  const fixture = createFixture(t);
  const { release, findings } = fixture.parse("sliding-argmax-deque", "1.0.2");
  assert.equal(noBlocking(findings), true, JSON.stringify(findings.items, null, 2));
  assert.equal(release.identity.format, "1.2");
  assert.equal(release.identity.version, "1.0.2");
});

test("format dispatch keeps 1.1 valid and rejects unsupported or non-string formats", (t) => {
  const fixture = createFixture(t);
  assert.equal(
    noBlocking(fixture.inspect("sliding-argmax-deque", "1.0.1").findings),
    true,
  );
  const unsupported = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('format = "1.2"', 'format = "9.9"'),
  );
  assert.equal(hasCode(unsupported.findings, "unsupported-format"), true);
  const numeric = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('format = "1.2"', "format = 1.2"),
  );
  assert.equal(hasCode(numeric.findings, "invalid-type"), true);
});

test("format_url and canonical_url follow the 1.2 release identity rules", (t) => {
  const fixture = createFixture(t);
  const missingFormatUrl = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('format_url = "https://algspec.org/formats/1.2/"\n', ""),
  );
  assert.equal(hasCode(missingFormatUrl.findings, "missing-field"), true);
  const oldFormatUrl = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace("formats/1.2/", "formats/1.1/"),
  );
  assert.equal(hasCode(oldFormatUrl.findings, "invalid-format-url"), true);
  const noSlash = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace("formats/1.2/", "formats/1.2"),
  );
  assert.equal(hasCode(noSlash.findings, "invalid-format-url"), true);

  for (const replacement of [
    "http://algspec.org/specs/sliding-argmax-deque-1.0.2.toml",
    "https://example.org/specs/sliding-argmax-deque-1.0.2.toml",
    "https://algspec.org/specs/sliding-argmax-deque-1.0.2.toml?x=1",
    "https://algspec.org/specs/sliding-argmax-deque-1.0.2.toml#top",
    "https://algspec.org/specs/sliding-argmax-deque-1.0.2.toml/",
    "https://algspec.org/specs/sliding-argmax-deque-1.0.2/",
  ]) {
    const { findings } = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
      text.replace(
        "https://algspec.org/specs/sliding-argmax-deque-1.0.2.toml",
        replacement,
      ),
    );
    assert.equal(hasCode(findings, "invalid-canonical-url"), true, replacement);
  }
  const versionMismatch = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('version = "1.0.2"', 'version = "1.0.3"'),
  );
  assert.equal(hasCode(versionMismatch.findings, "invalid-canonical-url"), true);
});

test("draft canonical_url is optional offline but required for publication and withdrawal", (t) => {
  const fixture = createFixture(t);
  const removeCanonical = (text) =>
    text.replace(/^canonical_url = .*\n/m, "");
  const offline = fixture.inspect("sliding-argmax-deque", "1.0.2", removeCanonical, {
    forPublication: false,
  });
  assert.equal(hasCode(offline.findings, "missing-canonical-url"), false);
  const publication = fixture.inspect("sliding-argmax-deque", "1.0.2", removeCanonical, {
    forPublication: true,
  });
  assert.equal(
    hasCode(publication.findings, "publication-canonical-url-missing", "publication"),
    true,
  );
  const withdrawn = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    removeCanonical(text)
      .replace('status = "draft"', 'status = "withdrawn"')
      .replace(
        'origin = "Derived from the observation that a later, strictly larger sample outlasts every earlier sample it dominates."',
        'origin = "Derived from the observation that a later, strictly larger sample outlasts every earlier sample it dominates."\nwithdrawal = "Test withdrawal."',
      ),
  );
  assert.equal(hasCode(withdrawn.findings, "missing-canonical-url"), true);
});

test("updated must be a quoted Gregorian date", (t) => {
  const fixture = createFixture(t);
  const native = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('updated = "2026-12-30"', "updated = 2026-12-30"),
  );
  assert.equal(hasCode(native.findings, "invalid-type"), true);
  const invalid = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('updated = "2026-12-30"', 'updated = "2026-02-29"'),
  );
  assert.equal(hasCode(invalid.findings, "invalid-date"), true);
});

test("discovery table is optional, nonempty and uses unique lines", (t) => {
  const fixture = createFixture(t);
  const removed = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(/\[discovery\]\n[\s\S]*?(?=\[assessment\])/, ""),
  );
  assert.equal(noBlocking(removed.findings), true);
  const empty = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(/\[discovery\][\s\S]*?(?=\[capabilities\])/, "[discovery]\n\n"),
  );
  assert.equal(hasCode(empty.findings, "empty-table"), true);
  const duplicate = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'problems = ["Find the earliest index of the maximum value in every fixed-width window",',
      'problems = ["Find the earliest index of the maximum value in every fixed-width window", "Find the earliest index of the maximum value in every fixed-width window",',
    ),
  );
  assert.equal(hasCode(duplicate.findings, "duplicate-value"), true);
  const unknown = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'search_terms = [',
      'extra_terms = ["bad"]\nsearch_terms = [',
    ),
  );
  assert.equal(hasCode(unknown.findings, "unknown-key"), true);
});

test("capabilities use strict names and boolean flags", (t) => {
  const fixture = createFixture(t);
  const stringFlag = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace("returns_position = true", 'returns_position = "true"'),
  );
  assert.equal(hasCode(stringFlag.findings, "invalid-type"), true);
  const hyphenated = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace("returns_position = true", "returns-position = true"),
  );
  assert.equal(hasCode(hyphenated.findings, "invalid-capability-key"), true);
  const empty = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      /\[capabilities\]\n[\s\S]*?(?=\[assessment\])/,
      "[capabilities]\n\n",
    ),
  );
  assert.equal(hasCode(empty.findings, "empty-table"), true);
  const unfamiliar = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      "returns_position = true",
      "returns_position = true\nsupports_unknown_feature = false",
    ),
  );
  assert.equal(noBlocking(unfamiliar.findings), true);
  const dotted = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace("returns_position = true", "supports.position = true"),
  );
  assert.equal(hasCode(dotted.findings, "invalid-type"), true);
});

test("relations enforce 1.2 kinds, evidence, duplicates and conditions", (t) => {
  const fixture = createFixture(t);
  const relation = (kind, target, extra = "") => `
[[relations]]
kind = "${kind}"
target = "${target}"
reason = "Test relation."
${extra}
`;
  const missingComparedSources = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    insertBefore(
      text,
      "[contract]",
      relation("compared-with", "Bloom filter", 'entry = "bloom-filter"'),
    ),
  );
  assert.equal(
    hasFinding(
      missingComparedSources.findings,
      (finding) => finding.code === "missing-field" && finding.path.includes("sources"),
    ),
    true,
  );
  const missingSourceId = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    insertBefore(
      text,
      "[contract]",
      relation(
        "compared-with",
        "Bloom filter",
        'entry = "bloom-filter"\nsources = ["missing-source"]',
      ),
    ),
  );
  assert.equal(hasCode(missingSourceId.findings, "unresolved-reference"), true);
  const duplicateEntry = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    insertBefore(
      text,
      "[contract]",
      `${relation("variant-of", "One name", 'entry = "bloom-filter"')}${relation(
        "variant-of",
        "Another name",
        'entry = "bloom-filter"',
      )}`,
    ),
  );
  assert.equal(hasCode(duplicateEntry.findings, "duplicate-relation"), true);
  const selfLink = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    insertBefore(
      text,
      "[contract]",
      relation("alternative", "Itself", 'entry = "sliding-argmax-deque"'),
    ),
  );
  assert.equal(hasCode(selfLink.findings, "self-relation"), true);
  const pinWithoutEntry = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    insertBefore(
      text,
      "[contract]",
      relation("alternative", "Somewhere", 'version = "1.0.0"'),
    ),
  );
  assert.equal(hasCode(pinWithoutEntry.findings, "forbidden-field"), true);
  const validConditional = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    insertBefore(
      text,
      "[contract]",
      relation("alternative", "Plain scan", 'conditions = "For tiny windows."'),
    ),
  );
  assert.equal(noBlocking(validConditional.findings), true);
  const missingSupersessionCondition = fixture.inspect(
    "sliding-argmax-deque",
    "1.0.2",
    (text) =>
      text
        .replace('supersession = "unknown"', 'supersession = "partial"')
        .replace(
          "[contract]",
          `${relation("superseded-by", "Newer method", 'entry = "bloom-filter"')}\n[contract]`,
        ),
  );
  assert.equal(hasCode(missingSupersessionCondition.findings, "missing-field"), true);
});

test("parameter bounds use exact integer and numeric comparisons", (t) => {
  const fixture = createFixture(t);
  const integerFloat = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('meaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 1', 'meaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 1.0'),
  );
  assert.equal(hasCode(integerFloat.findings, "invalid-type"), true);
  const empty = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'meaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 1',
      'meaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 1\nmax = 1\nmin_open = true',
    ),
  );
  assert.equal(hasCode(empty.findings, "empty-interval"), true);
  const booleanDefault = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'meaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 1',
      'meaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 1\ndefault = false',
    ),
  );
  assert.equal(hasCode(booleanDefault.findings, "invalid-type"), true);
  const exact = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'id = "k"\ntype = "integer"\nmeaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 1',
      'id = "k"\ntype = "real"\nmeaning = "Number of consecutive samples per window. Advance by one sample per output."\nmin = 9007199254740993\ndefault = 9007199254740992',
    ),
  );
  assert.equal(hasCode(exact.findings, "out-of-range"), true);
});

test("contract sentinel and conditional fields follow the closed rules", (t) => {
  const fixture = createFixture(t);
  const multiNone = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'preconditions = ["The implementation can represent the supplied values, width and all input positions exactly."]',
      'preconditions = ["none", "Other condition."]',
    ),
  );
  assert.equal(hasCode(multiNone.findings, "invalid-none"), true);
  const forbiddenRandomness = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'freedom = ["Choose the deque representation, output interface and local error encoding while preserving the timing and order of results."]',
      'freedom = ["Choose the deque representation, output interface and local error encoding while preserving the timing and order of results."]\nrandomness = "Forbidden without randomized property."',
    ),
  );
  assert.equal(hasCode(forbiddenRandomness.findings, "forbidden-field"), true);
  const forbiddenAccuracy = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'freedom = ["Choose the deque representation, output interface and local error encoding while preserving the timing and order of results."]',
      'freedom = ["Choose the deque representation, output interface and local error encoding while preserving the timing and order of results."]\naccuracy = "Forbidden without approximate property."',
    ),
  );
  assert.equal(hasCode(forbiddenAccuracy.findings, "forbidden-field"), true);
});

test("complexity constant phrase is reserved for a singleton symbols array", (t) => {
  const fixture = createFixture(t);
  const multi = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'symbols = ["n = input length", "k = valid window width"]',
      'symbols = ["constant", "n = input length"]',
    ),
  );
  assert.equal(hasCode(multi.findings, "invalid-symbols"), true);
  const singleton = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'symbols = ["n = input length", "k = valid window width"]',
      'symbols = ["constant"]',
    ),
  );
  assert.equal(noBlocking(singleton.findings), true);
});

test("observations and measured or published evidence rules remain strict", (t) => {
  const fixture = createFixture(t);
  const removed = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(/\[\[observations\]\]\n[\s\S]*?(?=\[\[checks\]\])/, ""),
  );
  assert.equal(noBlocking(removed.findings), true);
  const judgment = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('basis = "analytical"', 'basis = "judgment"'),
  );
  assert.equal(hasCode(judgment.findings, "forbidden-observation"), true);
  const measured = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('basis = "analytical"', 'basis = "measured"'),
  );
  for (const key of ["implementation", "protocol", "runs", "date"]) {
    assert.equal(
      hasFinding(
        measured.findings,
        (finding) => finding.code === "missing-field" && finding.path.includes(key),
      ),
      true,
      key,
    );
  }
  const published = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('basis = "analytical"', 'basis = "published"'),
  );
  assert.equal(
    hasFinding(
      published.findings,
      (finding) => finding.code === "missing-field" && finding.path.includes("sources"),
    ),
    true,
  );
  const unit = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('unit = "bytes"', 'unit = "ms"'),
  );
  assert.equal(hasCode(unit.findings, "incompatible-unit"), true);
  const nan = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace("value = 8192", "value = nan"),
  );
  assert.equal(hasCode(nan.findings, "invalid-type"), true);
  const reversed = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'statistic = "capacity"\nvalue = 8192',
      'statistic = "range"\nlow = 10\nhigh = 5',
    ),
  );
  assert.equal(hasCode(reversed.findings, "reversed-interval"), true);
});

test("cases and checks enforce exclusivity and behavioral coverage", (t) => {
  const fixture = createFixture(t);
  const exclusive = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      'expected = \'[0, 1]\'',
      'expected = \'[0, 1]\'\nerror = "invalid-width"',
    ),
  );
  assert.equal(hasCode(exclusive.findings, "exclusive-fields"), true);
  const duplicateJson = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace(
      `input = '{"x": [5, 5, 1], "k": 2}'`,
      `input = '{"x": [5, 5, 1], "x": [5], "k": 2}'`,
    ),
  );
  assert.equal(hasCode(duplicateJson.findings, "duplicate-json-key"), true);
  const noBehavioral = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replaceAll('kind = "example"', 'kind = "review"')
      .replaceAll('kind = "differential"', 'kind = "review"')
      .replaceAll('kind = "property"', 'kind = "review"'),
  );
  assert.equal(hasCode(noBehavioral.findings, "missing-behavioral-check"), true);
});

test("review status requires current-release evidence and valid check references", (t) => {
  const fixture = createFixture(t);
  const reproduced = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('status = "draft"', 'status = "reproduced"'),
  );
  assert.equal(hasCode(reproduced.findings, "missing-review"), true);
  assert.equal(hasCode(reproduced.findings, "missing-reproduction"), true);

  const reviewed = fixture.parse("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('status = "draft"', 'status = "reviewed"') +
    `\n[[reviews]]
id = "editorial-one"
kind = "editorial"
reviewer = "Independent Editor"
date = "2026-12-30"
result = "pass"
report = "Reviewed the complete release."
independent = true
`,
  );
  assert.equal(noBlocking(reviewed.findings), true);

  const badRef = fixture.inspect("sliding-argmax-deque", "1.0.2", (text) =>
    text.replace('status = "draft"', 'status = "reviewed"') +
    `\n[[reviews]]
id = "editorial-one"
kind = "editorial"
reviewer = "Independent Editor"
date = "2026-12-30"
result = "pass"
report = "Reviewed the complete release."
independent = true

[[reviews]]
id = "reproduction-one"
kind = "reproduction"
reviewer = "Independent Implementer"
date = "2026-12-30"
result = "pass"
report = "Implemented all checks."
independent = true
implementation = "implementation-one"
language = "Rust"
checks = ["missing-check"]
`,
  );
  assert.equal(hasCode(badRef.findings, "unresolved-reference"), true);
});

test("catalog supersession orientation coalesces both spellings and rejects cycles", (t) => {
  const root = mkdtempSync(join(tmpdir(), "algspec-1-2-catalog-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "catalog"), { recursive: true });
  const release = (id, relations) => ({
    sourcePath: `entries/${id}/${id}-1.0.0.toml`,
    identity: {
      id,
      version: "1.0.0",
      status: "draft",
      title: id,
      summary: "Fixture.",
      format: "1.2",
      formatUrl: "https://algspec.org/formats/1.2/",
      canonicalUrl: `https://algspec.org/specs/${id}-1.0.0.toml`,
      updated: "2026-12-30",
      license: "CC0-1.0",
      fileName: `${id}-1.0.0.toml`,
    },
    raw: { relations },
  });
  const relations = (kind, entry) => [
    { kind, target: "Other", entry, reason: "Fixture.", conditions: "Fixture." },
  ];
  const sameEdge = new Map([
    ["method-a@1.0.0", release("method-a", relations("supersedes", "method-b"))],
    ["method-b@1.0.0", release("method-b", relations("superseded-by", "method-a"))],
  ]);
  const sameFindings = new Findings();
  CatalogValidator.validate(root, sameEdge, sameFindings, false);
  assert.equal(hasCode(sameFindings, "supersession-cycle", "publication"), false);

  const cycle = new Map([
    ["method-a@1.0.0", release("method-a", relations("supersedes", "method-b"))],
    ["method-b@1.0.0", release("method-b", relations("supersedes", "method-a"))],
  ]);
  const cycleFindings = new Findings();
  CatalogValidator.validate(root, cycle, cycleFindings, false);
  assert.equal(hasCode(cycleFindings, "supersession-cycle", "publication"), true);
});

test("legacy format 1.0 remains readable without format_url and canonical_url", (t) => {
  const fixture = createFixture(t);
  const legacy = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text
      .replace('format = "1.1"', 'format = "1.0"')
      .split("\n")
      .filter((line) => !line.startsWith("format_url =") && !line.startsWith("canonical_url ="))
      .join("\n"),
    { forPublication: true },
  );
  assert.equal(legacy.release?.identity.format, "1.0");
  assert.equal(noBlocking(legacy.findings), true, JSON.stringify(legacy.findings.items, null, 2));
  const upgradedWithOldUrl = fixture.inspect("sliding-argmax-deque", "1.0.1", (text) =>
    text
      .replace('format = "1.1"', 'format = "1.0"')
      .split("\n")
      .filter((line) => !line.startsWith("format_url ="))
      .join("\n"),
  );
  assert.equal(hasCode(upgradedWithOldUrl.findings, "unknown-key"), true);
});
