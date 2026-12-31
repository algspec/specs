// Pins taxonomy resolution, capability admission, editorial overlays, graph/backlink derivation and reports.
// Not responsible for website rendering or deployment behavior.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { loadOverlays, buildDiscoveryModel, buildDiscoveryReports, validateOverlayCycles } from "../validator/discovery.js";
import { Findings } from "../validator/diagnostics.js";
import { loadTaxonomy, validateReleaseCapabilities } from "../validator/taxonomy.js";

const collectionRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function copyCollection(t) {
  const root = mkdtempSync(join(tmpdir(), "algspec-discovery-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ["entries", "catalog", "taxonomy"]) {
    cpSync(join(collectionRoot, name), join(root, name), { recursive: true });
  }
  return root;
}

function hasCode(findings, code) {
  return findings.items.some((finding) => finding.code === code);
}

test("task synonyms resolve for capability admission and canonical remapping is rejected", (t) => {
  const root = copyCollection(t);
  const termsPath = join(root, "taxonomy", "terms.json");
  const terms = JSON.parse(readFileSync(termsPath, "utf8"));
  const term = terms.terms.find((item) => item.id === "approximate-membership");
  term.synonyms.push("probabilistic-membership");
  writeFileSync(termsPath, JSON.stringify(terms, null, 2));

  const releasePath = join(root, "entries", "bloom-filter", "bloom-filter-1.0.1.toml");
  const release = readFileSync(releasePath, "utf8").replace(
    'tasks = ["approximate-membership", "candidate-filtering"]',
    'tasks = ["probabilistic-membership", "candidate-filtering"]',
  );
  writeFileSync(releasePath, release);
  const findings = new Findings();
  const taxonomy = loadTaxonomy(root, findings);
  assert.equal(hasCode(findings, "taxonomy-synonym-conflict"), false);
  assert.equal(taxonomy.resolveTask("probabilistic-membership"), "approximate-membership");
  const releaseMap = new Map([
    [
      "bloom-filter@1.0.1",
      {
        sourcePath: "entries/bloom-filter/bloom-filter-1.0.1.toml",
        raw: { classification: { tasks: ["probabilistic-membership"] }, capabilities: { supports_deletion: false } },
      },
    ],
  ]);
  validateReleaseCapabilities(taxonomy, releaseMap, findings, true);
  assert.equal(hasCode(findings, "unregistered-capability"), false);
  assert.equal(hasCode(findings, "inapplicable-capability"), false);

  // Trying to remap another canonical term is a blocking registry error.
  const bad = copyCollection(t);
  const badTerms = JSON.parse(readFileSync(join(bad, "taxonomy", "terms.json"), "utf8"));
  badTerms.terms.find((item) => item.id === "approximate-membership").synonyms.push("membership");
  writeFileSync(join(bad, "taxonomy", "terms.json"), JSON.stringify(badTerms, null, 2));
  const badFindings = new Findings();
  loadTaxonomy(bad, badFindings);
  assert.equal(hasCode(badFindings, "taxonomy-canonical-remap"), true);
});

test("unregistered capabilities block publication while valid claims pass", (t) => {
  const root = copyCollection(t);
  const findings = new Findings();
  const taxonomy = loadTaxonomy(root, findings);
  const releaseMap = new Map([
    [
      "fixture@1.0.0",
      {
        sourcePath: "entries/fixture/fixture-1.0.0.toml",
        raw: {
          classification: { tasks: ["approximate-membership"] },
          capabilities: { supports_unknown_future_mode: true },
        },
      },
    ],
  ]);
  validateReleaseCapabilities(taxonomy, releaseMap, findings, true);
  assert.equal(hasCode(findings, "unregistered-capability"), true);

  const inapplicable = new Findings();
  validateReleaseCapabilities(
    taxonomy,
    new Map([
      [
        "fixture@1.0.0",
        {
          sourcePath: "entries/fixture/fixture-1.0.0.toml",
          raw: {
            classification: { tasks: ["sorting"] },
            capabilities: { supports_deletion: true },
          },
        },
      ],
    ]),
    inapplicable,
    true,
  );
  assert.equal(hasCode(inapplicable, "inapplicable-capability"), true);
});

test("editorial overlays resolve, appear as editorial links, retire after authored links and reject cycles", (t) => {
  const root = copyCollection(t);
  mkdirSync(join(root, "catalog", "overlays"), { recursive: true });
  writeFileSync(
    join(root, "catalog", "overlays", "bloom-links.json"),
    JSON.stringify({
      overlays: [
        {
          source: "bloom-filter",
          source_version: "1.0.0",
          kind: "alternative",
          target: "Binary Fuse Filter",
          entry: "binary-fuse-filter",
          reason: "Reviewed editorial link for the historical release.",
        },
      ],
    }),
  );
  const findings = new Findings();
  const taxonomy = loadTaxonomy(root, findings);
  const release = (id, version, status, raw) => ({
    sourcePath: `entries/${id}/${id}-${version}.toml`,
    identity: {
      id,
      version,
      status,
      title: id,
      summary: "Fixture.",
      format: "1.2",
      formatUrl: "https://algspec.org/formats/1.2/",
      canonicalUrl: `https://algspec.org/specs/${id}-${version}.toml`,
      updated: "2026-12-30",
      license: "CC0-1.0",
      fileName: `${id}-${version}.toml`,
    },
    raw,
  });
  const releases = new Map([
    [
      "bloom-filter@1.0.0",
      release("bloom-filter", "1.0.0", "draft", {
        classification: { tasks: ["approximate-membership"], techniques: ["hashing"], aliases: ["Bloom"] },
        relations: [],
      }),
    ],
    [
      "binary-fuse-filter@1.0.0",
      release("binary-fuse-filter", "1.0.0", "draft", {
        classification: { tasks: ["approximate-membership"], techniques: ["hashing"], aliases: ["Binary Fuse"] },
        relations: [],
      }),
    ],
  ]);
  const overlays = loadOverlays(root, releases, taxonomy, findings);
  assert.equal(overlays.length, 1);
  const decisions = new Map([
    ["bloom-filter", { id: "bloom-filter", recommendedVersion: "1.0.0", previewVersion: null, notices: [] }],
    ["binary-fuse-filter", { id: "binary-fuse-filter", recommendedVersion: "1.0.0", previewVersion: null, notices: [] }],
  ]);
  const model = buildDiscoveryModel(releases, decisions, taxonomy, overlays);
  assert.equal(model.relationships.length, 1);
  assert.equal(model.relationships[0].origin, "editorial");
  assert.equal(model.suggestions["bloom-filter"].length, 0);
  assert.equal(model.relationships.some((edge) => edge.to === "binary-fuse-filter"), true);

  // An authored equivalent retires the overlay from current navigation.
  releases.get("bloom-filter@1.0.0").raw.relations = [
    { kind: "alternative", target: "Binary Fuse Filter", entry: "binary-fuse-filter", reason: "Declared." },
  ];
  const retired = loadOverlays(root, releases, taxonomy, new Findings());
  assert.equal(retired.length, 0);

  // Overlay supersession participates in cycle detection.
  const cycleFindings = new Findings();
  validateOverlayCycles(
    new Map([
      ["method-a@1.0.0", release("method-a", "1.0.0", "draft", { relations: [{ kind: "supersedes", target: "Method B", entry: "method-b", reason: "x", conditions: "y" }] })],
      ["method-b@1.0.0", release("method-b", "1.0.0", "draft", { relations: [] })],
    ]),
    new Map([
      ["method-a", { id: "method-a", recommendedVersion: null, previewVersion: "1.0.0", notices: [] }],
      ["method-b", { id: "method-b", recommendedVersion: null, previewVersion: "1.0.0", notices: [] }],
    ]),
    [
      {
        from: "method-b",
        from_version: "1.0.0",
        to: "method-a",
        kind: "supersedes",
        reason: "x",
        conditions: "y",
        origin: "editorial",
      },
    ],
    cycleFindings,
  );
  assert.equal(hasCode(cycleFindings, "supersession-cycle"), true);
});
