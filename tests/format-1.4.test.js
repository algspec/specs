// Pins the Algorithm Specification 1.4 randomness category schema and conditional profile rules.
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
const randomnessTable = `[randomness]
result_correctness = "one-sided-error"
randomness_phase = ["construction", "query"]
runtime_guarantee = "expected"
space_guarantee = "bounded"
failure_detection = "impossible"
failure_recovery = ["accept-error"]
reproducibility = "deterministic-seed"
error_configurability = "configurable"

`;

function randomizedTemplate() {
  let text = example.replace(
    'properties = ["deterministic", "exact", "online"]',
    'properties = ["randomized", "approximate", "online"]',
  );
  text = text.replace(
    'freedom = ["Choose any constant-time deque representation and local error encoding."]',
    'freedom = ["Choose any constant-time deque representation and local error encoding."]\nrandomness = "Uses independent uniform random choices while building and querying a candidate filter."\naccuracy = "May return a false positive at the configured rate and never returns a false negative."',
  );
  text = text.replace("[assessment]\n", `${randomnessTable}[assessment]\n`);
  text += `
[[checks]]
id = "statistical"
operations = ["scan"]
kind = "statistical"
procedure = "Repeat seeded trials at the configured error rate and record outcomes."
acceptance = "Observed error frequency stays within the declared confidence interval."
`;
  return text;
}

function createFixture(t, base = example) {
  const root = mkdtempSync(join(tmpdir(), "algspec-1-4-tests-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(join(collectionRoot, "taxonomy"), join(root, "taxonomy"), { recursive: true });
  const id = "sliding-argmax-deque";
  const version = "1.0.0";

  function inspect(mutate = null, inspectOptions = {}) {
    const forPublication = inspectOptions.forPublication ?? true;
    const source = base;
    const text = mutate === null ? source : mutate(source);
    const directory = join(root, inspectOptions.directoryName ?? id);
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

function hasCode(findings, code, severity = "error") {
  return findings.items.some((finding) => finding.code === code && finding.severity === severity);
}

function noBlocking(findings) {
  return !findings.items.some(
    (finding) => finding.severity === "error" || finding.severity === "publication",
  );
}

test("complete 1.4 template is valid for publication and remains deterministic without a randomness table", (t) => {
  const fixture = createFixture(t);
  const { release, findings } = fixture.parse();
  assert.equal(noBlocking(findings), true, JSON.stringify(findings.items, null, 2));
  assert.equal(release.identity.format, "1.4");
  assert.equal(Object.hasOwn(release.raw, "randomness"), false);
  assert.match(example, /format = "1\.4"/);
  assert.match(example, /formats\/1\.4\//);
});

test("1.4 randomized entry accepts a complete machine-readable randomness profile", (t) => {
  const fixture = createFixture(t, randomizedTemplate());
  const { release, findings } = fixture.parse();
  assert.equal(noBlocking(findings), true, JSON.stringify(findings.items, null, 2));
  assert.equal(release.raw.randomness.result_correctness, "one-sided-error");
  assert.deepEqual(release.raw.randomness.randomness_phase, ["construction", "query"]);
  assert.deepEqual(release.raw.randomness.failure_recovery, ["accept-error"]);
});

test("1.4 requires [randomness] for randomized entries and forbids it for deterministic entries", (t) => {
  const deterministic = createFixture(t);
  const forbidden = deterministic.inspect(
    () => example.replace("[assessment]\n", `${randomnessTable}[assessment]\n`),
  );
  assert.equal(hasCode(forbidden.findings, "forbidden-field"), true);

  const randomized = createFixture(t, randomizedTemplate());
  const missing = randomized.inspect((text) => text.replace(randomnessTable, ""));
  assert.equal(
    missing.findings.items.some(
      (finding) => finding.code === "missing-field" && finding.path === "/randomness",
    ),
    true,
  );
});

test("1.4 closed randomness schema rejects unknown fields, invalid enums and duplicate arrays", (t) => {
  const fixture = createFixture(t, randomizedTemplate());
  const unknown = fixture.inspect((text) =>
    text.replace('result_correctness = "one-sided-error"', 'result_correctness = "one-sided-error"\nunknown = true'),
  );
  assert.equal(hasCode(unknown.findings, "unknown-key"), true);

  for (const [key, value] of [
    ["result_correctness", '"probable"'],
    ["runtime_guarantee", '"eventual"'],
    ["space_guarantee", '"boundless"'],
    ["failure_detection", '"sometimes"'],
    ["reproducibility", '"seeded"'],
    ["error_configurability", '"tunable"'],
  ]) {
    const invalid = fixture.inspect((text) =>
      text.replace(new RegExp(`^${key} = .*$`, "m"), `${key} = ${value}`),
    );
    assert.equal(hasCode(invalid.findings, "invalid-enum"), true, key);
  }

  const duplicatePhase = fixture.inspect((text) =>
    text.replace('randomness_phase = ["construction", "query"]', 'randomness_phase = ["query", "query"]'),
  );
  assert.equal(hasCode(duplicatePhase.findings, "duplicate-value"), true);

  const emptyPhase = fixture.inspect((text) =>
    text.replace('randomness_phase = ["construction", "query"]', "randomness_phase = []"),
  );
  assert.equal(hasCode(emptyPhase.findings, "invalid-type"), true);

  const missingField = fixture.inspect((text) =>
    text.replace(/^reproducibility = .*\n/m, ""),
  );
  assert.equal(hasCode(missingField.findings, "missing-field"), true);
});

test("1.4 randomness correctness must agree with classification exactness", (t) => {
  const fixture = createFixture(t);
  const conflict = fixture.inspect(() =>
    example
      .replace(
        'properties = ["deterministic", "exact", "online"]',
        'properties = ["randomized", "approximate", "online"]',
      )
      .replace(
        'freedom = ["Choose any constant-time deque representation and local error encoding."]',
        'freedom = ["Choose any constant-time deque representation and local error encoding."]\nrandomness = "Random choices."\naccuracy = "Bounded error."',
      )
      .replace("[assessment]\n", `${randomnessTable.replace('result_correctness = "one-sided-error"', 'result_correctness = "exact"')}[assessment]\n`) +
    `
[[checks]]
id = "statistical"
operations = ["scan"]
kind = "statistical"
procedure = "Repeat seeded trials."
acceptance = "Outcomes stay within bounds."
`,
  );
  assert.equal(hasCode(conflict.findings, "classification-conflict"), true);
});

test("1.4 format dispatch and URL rules require edition 1.4", (t) => {
  const fixture = createFixture(t);
  const unsupported = fixture.inspect((text) => text.replace('format = "1.4"', 'format = "9.9"'));
  assert.equal(hasCode(unsupported.findings, "unsupported-format"), true);
  const oldUrl = fixture.inspect((text) => text.replace("formats/1.4/", "formats/1.3/"));
  assert.equal(hasCode(oldUrl.findings, "invalid-format-url"), true);
  const numeric = fixture.inspect((text) => text.replace('format = "1.4"', "format = 1.4"));
  assert.equal(hasCode(numeric.findings, "invalid-type"), true);
});

test("1.4 catalog recommends only published releases with blank dates allowed", (t) => {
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
  writeCatalog();
  const draft = fixture.parse();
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
  assert.equal(noBlocking(publishedFindings), true, JSON.stringify(publishedFindings.items));
});
