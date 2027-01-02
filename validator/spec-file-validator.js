// Validates one AlgSpec 1.1–1.4 TOML release against the declared closed schema and cross-record rules.
// Not responsible for catalog selection, byte inventory or generated routes.
// Called by Program for each entry file discovered in a collection.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, dirname, relative } from "node:path";
import { TextDecoder } from "node:util";
import { parse as parseToml, TomlError } from "smol-toml";
import { JsonSyntaxError, inspectJson } from "./strict-json.js";
import {
  addUnique,
  blankDateValue,
  boolValue,
  checkKinds,
  checkKeys,
  dateValue,
  enumArray,
  enumValue,
  idArray,
  implementations,
  intValue,
  isId,
  isLanguage,
  isLicense,
  isText,
  isTomlTable,
  isVersion,
  lineArray,
  metricUnits,
  metrics,
  performanceBases,
  recordArray,
  randomnessErrorConfigurability,
  randomnessFailureDetection,
  randomnessFailureRecovery,
  randomnessPhases,
  randomnessReproducibility,
  randomnessResultCorrectness,
  randomnessRuntimeGuarantees,
  randomnessSpaceGuarantees,
  relationKinds,
  relationKinds12,
  sourceKinds,
  statistics,
  statuses,
  statuses13,
  stringValue,
  supersessions,
  tableValue,
  textArray,
  unitValues,
} from "./toml-rules.js";

const EXPECTED_FORMATS = {
  "1.0": null,
  "1.1": "https://algspec.org/formats/1.1/",
  "1.2": "https://algspec.org/formats/1.2/",
  "1.3": "https://algspec.org/formats/1.3/",
  "1.4": "https://algspec.org/formats/1.4/",
};
const LEGACY_10_FORMAT_URL = "https://algspec.org/formats/1.0/";
const CANONICAL_PREFIX = "https://algspec.org/specs/";
const MAX_LONG = 9223372036854775807n;
const MIN_LONG = -9223372036854775808n;
const CAPABILITY_KEY_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

const rootBaseKeys = [
  "spec",
  "classification",
  "assessment",
  "relations",
  "contract",
  "parameters",
  "method",
  "invariants",
  "operations",
  "complexity",
  "costs",
  "performance",
  "observations",
  "checks",
  "cases",
  "sources",
  "reviews",
];
const rootKeys = rootBaseKeys;
const rootKeys12 = [
  "spec",
  "classification",
  "discovery",
  "capabilities",
  ...rootBaseKeys.slice(2),
];
const rootKeys14 = [
  "spec",
  "classification",
  "discovery",
  "capabilities",
  ...rootBaseKeys.slice(2),
  "randomness",
];
const rootRequired = [
  "spec",
  "classification",
  "assessment",
  "contract",
  "method",
  "invariants",
  "operations",
  "complexity",
  "costs",
  "performance",
  "checks",
];
const specKeys = [
  "format",
  "format_url",
  "id",
  "version",
  "canonical_url",
  "title",
  "summary",
  "status",
  "language",
  "updated",
  "authors",
  "license",
  "origin",
  "maintainers",
  "change",
  "withdrawal",
];
const specKeys13 = [
  "format",
  "format_url",
  "id",
  "version",
  "canonical_url",
  "title",
  "summary",
  "status",
  "independent_ai_review",
  "human_review",
  "language",
  "updated",
  "authors",
  "license",
  "origin",
  "maintainers",
  "change",
  "withdrawal",
];
const specRequired = [
  "format",
  "format_url",
  "id",
  "version",
  "title",
  "summary",
  "status",
  "language",
  "updated",
  "authors",
  "license",
  "origin",
];
const specRequired13 = [
  "format",
  "format_url",
  "id",
  "version",
  "title",
  "summary",
  "status",
  "independent_ai_review",
  "human_review",
  "language",
  "updated",
  "authors",
  "license",
  "origin",
];
const classificationKeys = [
  "kind",
  "domains",
  "tasks",
  "techniques",
  "inputs",
  "access",
  "execution",
  "properties",
  "aliases",
  "tags",
  "resources",
  "maturity",
];
const classificationRequired = [
  "kind",
  "domains",
  "tasks",
  "techniques",
  "inputs",
  "access",
  "execution",
  "properties",
];
const accessValues = [
  "sequential",
  "random-access",
  "streaming",
  "external-memory",
  "distributed",
  "in-memory",
];
const executionValues = ["serial", "parallel", "concurrent", "distributed", "simd", "gpu"];
const propertyValues = [
  "deterministic",
  "randomized",
  "exact",
  "approximate",
  "online",
  "offline",
  "stable",
  "unstable",
  "in-place",
  "out-of-place",
  "persistent",
  "mutable",
  "immutable",
  "incremental",
  "adaptive",
];
const resourceValues = ["cpu", "memory", "bandwidth", "storage", "network", "energy", "latency"];
const kindValues = ["algorithm", "data-structure", "algorithm-family", "computational-protocol"];
const maturityValues = ["experimental", "established", "historical", "unknown"];
const randomnessKeys = [
  "result_correctness",
  "randomness_phase",
  "runtime_guarantee",
  "space_guarantee",
  "failure_detection",
  "failure_recovery",
  "reproducibility",
  "error_configurability",
];
const assessmentKeys = [
  "applications",
  "avoid",
  "strengths",
  "drawbacks",
  "implementation",
  "difficulty_reason",
  "failure_modes",
  "supersession",
  "selection_advice",
  "prerequisites",
  "maintenance",
  "portability",
];
const assessmentRequired = [
  "applications",
  "avoid",
  "strengths",
  "drawbacks",
  "implementation",
  "difficulty_reason",
  "failure_modes",
  "supersession",
];
const maintenanceValues = ["low", "moderate", "high", "unknown"];
const relationKeys = ["kind", "target", "entry", "version", "reason", "conditions", "sources"];
const relationRequired = ["kind", "target", "reason"];
const contractKeys = [
  "inputs",
  "outputs",
  "preconditions",
  "postconditions",
  "errors",
  "edge_cases",
  "freedom",
  "randomness",
  "accuracy",
  "concurrency",
  "persistence",
];
const contractRequired = [
  "inputs",
  "outputs",
  "preconditions",
  "postconditions",
  "errors",
  "edge_cases",
  "freedom",
];
const parameterKeys = [
  "id",
  "type",
  "meaning",
  "min",
  "max",
  "min_open",
  "max_open",
  "choices",
  "default",
  "guidance",
];
const parameterRequired = ["id", "type", "meaning"];
const parameterTypes = ["integer", "real", "boolean", "choice", "string"];
const methodKeys = [
  "state",
  "steps",
  "correctness",
  "pitfalls",
  "optimizations",
  "implementation_notes",
  "example",
];
const methodRequired = ["state", "steps", "correctness", "pitfalls"];
const invariantKeys = ["id", "statement", "when"];
const operationKeys = ["id", "behavior", "invariants", "steps", "errors"];
const operationRequired = ["id", "behavior", "invariants"];
const complexityKeys = ["symbols", "model", "space", "reason"];
const costKeys = [
  "operation",
  "worst",
  "typical",
  "best",
  "expected",
  "amortized",
  "auxiliary",
  "io",
];
const costRequired = ["operation", "worst", "typical"];
const performanceKeys = [
  "id",
  "operation",
  "basis",
  "workload",
  "environment",
  "expectation",
  "bottlenecks",
  "sensitivity",
  "comparison",
  "evidence",
  "limitations",
  "sources",
  "implementation",
  "protocol",
  "runs",
  "date",
];
const performanceRequired = [
  "id",
  "operation",
  "basis",
  "workload",
  "environment",
  "expectation",
  "bottlenecks",
  "sensitivity",
  "comparison",
  "evidence",
  "limitations",
];
const observationKeys = [
  "scenario",
  "metric",
  "unit",
  "statistic",
  "value",
  "low",
  "high",
  "scope",
  "samples",
];
const observationRequired = ["scenario", "metric", "unit", "statistic", "scope"];
const checkFieldKeys = [
  "id",
  "operations",
  "kind",
  "procedure",
  "acceptance",
  "invariants",
  "cases",
  "seed",
];
const checkFieldRequired = ["id", "operations", "kind", "procedure", "acceptance"];
const caseKeys = ["id", "operation", "input", "expected", "error", "note"];
const caseRequired = ["id", "operation", "input"];
const sourceKeys = ["id", "kind", "title", "locator", "authors", "year", "note"];
const sourceRequired = ["id", "kind", "title", "locator"];
const reviewKeys = [
  "id",
  "kind",
  "reviewer",
  "date",
  "result",
  "report",
  "independent",
  "implementation",
  "language",
  "checks",
];
const reviewRequired = [
  "id",
  "kind",
  "reviewer",
  "date",
  "result",
  "report",
  "independent",
];
const reviewKinds = ["editorial", "reproduction"];
const reviewResults = ["pass", "fail", "inconclusive"];

function utf8Text(bytes, strict) {
  const decoder = new TextDecoder("utf-8", { fatal: strict });
  return decoder.decode(bytes);
}

function validate(fullPath, collectionRoot, findings, forPublication) {
  const relativePath = relative(collectionRoot, fullPath).replaceAll("\\", "/");
  const fileName = basename(fullPath);
  const bytes = readFileSync(fullPath);
  let text;
  try {
    text = utf8Text(bytes, true);
  } catch {
    findings.error("invalid-utf8", relativePath, "", "File is not valid UTF-8.");
    return null;
  }
  if (text.length > 0 && text.charCodeAt(0) === 0xfeff) {
    findings.error("byte-order-mark", relativePath, "", "File must not start with a UTF-8 byte order mark.");
    return null;
  }

  let root;
  try {
    root = parseToml(text, { integersAsBigInt: true, unsafeKeyBehaviour: "keep" });
  } catch (error) {
    if (error instanceof TomlError) {
      findings.error("toml-syntax", relativePath, "", error.message);
      return null;
    }
    findings.error("toml-model", relativePath, "", error instanceof Error ? error.message : String(error));
    return null;
  }

  const rawSpec = isTomlTable(root.spec) ? root.spec : null;
  const rawFormat =
    rawSpec !== null && Object.hasOwn(rawSpec, "format") ? rawSpec.format : null;
  const edition =
    rawFormat === "1.0"
      ? "1.0"
      : rawFormat === "1.1"
        ? "1.1"
        : rawFormat === "1.4"
          ? "1.4"
          : rawFormat === "1.3"
            ? "1.3"
            : "1.2";
  const supportsDiscovery = edition === "1.2" || edition === "1.3" || edition === "1.4";
  checkKeys(
    root,
    "",
    findings,
    relativePath,
    edition === "1.4" ? rootKeys14 : supportsDiscovery ? rootKeys12 : rootKeys,
    rootRequired,
  );
  const identity = validateSpec(root, relativePath, fileName, findings, forPublication, edition);
  if (identity === null) return null;
  const directoryName = basename(dirname(fullPath));
  if (forPublication && directoryName !== identity.id) {
    findings.publication(
      "publication-directory-mismatch",
      relativePath,
      "spec/id",
      "Published releases must live in entries/<id>/ matching spec.id.",
      identity.id,
      directoryName,
    );
  }

  const classification = validateClassification(root, relativePath, findings);
  validateRandomness(root, relativePath, findings, classification.properties, edition);
  if (supportsDiscovery) validateDiscoveryAndCapabilities(root, relativePath, findings);
  const relationSources = validateAssessmentAndRelations(
    root,
    relativePath,
    findings,
    edition,
    identity,
  );
  validateContract(
    root,
    relativePath,
    findings,
    classification.properties,
    classification.execution,
  );
  validateParameters(root, relativePath, findings);
  const identifiers = validateMethodAndInvariants(root, relativePath, findings);
  validateOperations(root, relativePath, findings, identifiers.invariantIds);
  validateComplexityAndCosts(root, relativePath, findings, identifiers.operationIds);
  validatePerformance(root, relativePath, findings, identifiers.operationIds, relationSources);
  validateObservations(root, relativePath, findings);
  validateChecksAndCases(
    root,
    relativePath,
    findings,
    identifiers.operationIds,
    identifiers.invariantIds,
    classification.properties,
    classification.execution,
  );
  validateSources(root, relativePath, findings, relationSources);
  validateReviews(root, relativePath, findings, identity, edition);

  const sha256 = createHash("sha256").update(bytes).digest("hex");
  return {
    sourcePath: relativePath,
    fileName,
    raw: root,
    identity,
    bytes: bytes.length,
    sha256,
  };
}

function validateSpec(root, file, fileName, findings, forPublication, edition) {
  const spec = tableValue(root, "spec", "", findings, file, true);
  if (spec === null) return null;
  const editionSpecKeys =
    edition === "1.0"
      ? specKeys.filter((key) => key !== "format_url" && key !== "canonical_url")
      : edition === "1.3" || edition === "1.4"
        ? specKeys13
        : specKeys;
  const editionSpecRequired =
    edition === "1.0"
      ? specRequired.filter((key) => key !== "format_url")
      : edition === "1.3" || edition === "1.4"
        ? specRequired13
        : specRequired;
  checkKeys(spec, "spec", findings, file, editionSpecKeys, editionSpecRequired);

  const expectedFormatUrl = EXPECTED_FORMATS[edition];
  const format = stringValue(spec, "format", "spec", findings, file, true, true);
  if (format !== null && format !== edition) {
    findings.error("unsupported-format", file, "spec/format", "Unsupported specification format.", {
      expected: edition,
      actual: format,
    });
  }
  let formatUrl = edition === "1.0" ? LEGACY_10_FORMAT_URL : null;
  if (edition !== "1.0") {
    formatUrl = stringValue(spec, "format_url", "spec", findings, file, true, true);
    if (formatUrl !== null && formatUrl !== expectedFormatUrl) {
      findings.error(
        "invalid-format-url",
        file,
        "spec/format_url",
        `format_url must use the exact ${edition} reference URL.`,
        { expected: expectedFormatUrl, actual: formatUrl },
      );
    }
  }
  const id = stringValue(spec, "id", "spec", findings, file, true, true);
  if (id !== null && !isId(id)) {
    findings.error("invalid-id", file, "spec/id", "spec.id is not a valid AlgSpec ID.", {
      actual: id,
    });
  }
  const version = stringValue(spec, "version", "spec", findings, file, true, true);
  if (version !== null && !isVersion(version)) {
    findings.error(
      "invalid-version",
      file,
      "spec/version",
      "spec.version must be three decimal components without leading zeros.",
      { actual: version },
    );
  }
  const status = enumValue(
    spec,
    "status",
    "spec",
    findings,
    file,
    true,
    edition === "1.3" || edition === "1.4" ? statuses13 : statuses,
  );
  const title = stringValue(spec, "title", "spec", findings, file, true, true);
  if (title !== null && ([...title].length < 1 || [...title].length > 160)) {
    findings.error(
      "invalid-length",
      file,
      "spec/title",
      "spec.title must contain 1 to 160 characters.",
    );
  }
  const summary = stringValue(spec, "summary", "spec", findings, file, true, true);
  if (summary !== null && ([...summary].length < 1 || [...summary].length > 400)) {
    findings.error(
      "invalid-length",
      file,
      "spec/summary",
      "spec.summary must contain 1 to 400 characters.",
    );
  }
  const language = stringValue(spec, "language", "spec", findings, file, true, true);
  if (language !== null && !isLanguage(language)) {
    findings.error(
      "invalid-language",
      file,
      "spec/language",
      "spec.language must be a two or three letter code with optional region.",
    );
  }
  const updated = dateValue(spec, "updated", "spec", findings, file, true);
  if (edition === "1.3" || edition === "1.4") {
    blankDateValue(spec, "independent_ai_review", "spec", findings, file, true, updated);
    blankDateValue(spec, "human_review", "spec", findings, file, true, updated);
  }
  lineArray(spec, "authors", "spec", findings, file, true);
  if (Object.hasOwn(spec, "maintainers")) {
    lineArray(spec, "maintainers", "spec", findings, file, false);
  }
  const license = stringValue(spec, "license", "spec", findings, file, true, true);
  if (license !== null && !isLicense(license)) {
    findings.error(
      "invalid-license",
      file,
      "spec/license",
      "spec.license is not a valid catalog license label.",
    );
  }
  stringValue(spec, "origin", "spec", findings, file, true);
  if (Object.hasOwn(spec, "change")) {
    stringValue(spec, "change", "spec", findings, file, false);
  }
  if (status === "withdrawn") {
    stringValue(spec, "withdrawal", "spec", findings, file, true);
  } else if (Object.hasOwn(spec, "withdrawal")) {
    findings.error(
      "forbidden-field",
      file,
      "spec/withdrawal",
      "spec.withdrawal is permitted only when status is 'withdrawn'.",
    );
  }

  let canonical = null;
  if (edition !== "1.0" && Object.hasOwn(spec, "canonical_url")) {
    canonical = stringValue(spec, "canonical_url", "spec", findings, file, false, true);
  }
  if (edition !== "1.0" && id !== null && version !== null) {
    const expectedName = `${id}-${version}.toml`;
    const expectedUrl = CANONICAL_PREFIX + expectedName;
    if (canonical === null && status !== null && status !== "draft") {
      findings.error(
        "missing-canonical-url",
        file,
        "spec/canonical_url",
        "canonical_url is required for published releases.",
      );
    }
    if (canonical !== null && canonical !== expectedUrl) {
      findings.error(
        "invalid-canonical-url",
        file,
        "spec/canonical_url",
        "canonical_url does not identify this exact release.",
        { expected: expectedUrl, actual: canonical },
      );
    }
    if (fileName !== expectedName) {
      findings.warning(
        "filename-mismatch",
        file,
        "spec/id",
        "Local filename differs from the canonical release filename.",
        expectedName,
        fileName,
      );
    }
    if (forPublication) {
      if (canonical === null) {
        findings.publication(
          "publication-canonical-url-missing",
          file,
          "spec/canonical_url",
          "A catalog publication requires canonical_url even for a draft.",
        );
      }
      if (fileName !== expectedName) {
        findings.publication(
          "publication-filename-mismatch",
          file,
          "spec/id",
          "Published filename must equal the derived release filename.",
          expectedName,
          fileName,
        );
      }
    }
  }
  if (edition === "1.0" && id !== null && fileName !== `${id}.toml`) {
    findings.warning(
      "legacy-filename-note",
      file,
      "spec/id",
      "Format 1.0 recommended the unversioned <id>.toml filename; content remains valid.",
      `${id}.toml`,
      fileName,
    );
  }
  if (
    id === null ||
    version === null ||
    status === null ||
    title === null ||
    summary === null ||
    format === null ||
    formatUrl === null ||
    updated === null ||
    license === null
  ) {
    return null;
  }
  return {
    id,
    version,
    status,
    title,
    summary,
    format,
    formatUrl,
    canonicalUrl: canonical ?? "",
    updated,
    license,
    fileName,
  };
}

function checkAtMostOne(properties, first, second, path, file, findings) {
  if (properties.has(first) && properties.has(second)) {
    findings.error(
      "classification-conflict",
      file,
      path,
      `Properties '${first}' and '${second}' cannot both apply.`,
    );
  }
}

function validateClassification(root, file, findings) {
  let properties = new Set();
  let execution = [];
  const cls = tableValue(root, "classification", "", findings, file, true);
  if (cls === null) return { properties, execution };
  checkKeys(cls, "classification", findings, file, classificationKeys, classificationRequired);
  enumValue(cls, "kind", "classification", findings, file, true, kindValues);
  for (const key of ["domains", "tasks", "techniques", "inputs"]) {
    idArray(cls, key, "classification", findings, file, true);
  }
  enumArray(cls, "access", "classification", findings, file, true, accessValues);
  execution =
    enumArray(cls, "execution", "classification", findings, file, true, executionValues) ??
    execution;
  const props =
    enumArray(cls, "properties", "classification", findings, file, true, propertyValues) ?? [];
  properties = new Set(props);
  if (Object.hasOwn(cls, "aliases")) {
    lineArray(cls, "aliases", "classification", findings, file, false);
  }
  if (Object.hasOwn(cls, "tags")) {
    idArray(cls, "tags", "classification", findings, file, false);
  }
  if (Object.hasOwn(cls, "resources")) {
    enumArray(cls, "resources", "classification", findings, file, false, resourceValues);
  }
  if (Object.hasOwn(cls, "maturity")) {
    enumValue(cls, "maturity", "classification", findings, file, false, maturityValues);
  }
  if (props.filter((value) => value === "deterministic" || value === "randomized").length !== 1) {
    findings.error(
      "classification-conflict",
      file,
      "classification/properties",
      "Exactly one of 'deterministic' and 'randomized' is required.",
    );
  }
  const pairs = [
    ["exact", "approximate"],
    ["online", "offline"],
    ["stable", "unstable"],
    ["in-place", "out-of-place"],
    ["mutable", "immutable"],
  ];
  for (const [first, second] of pairs) {
    checkAtMostOne(properties, first, second, "classification/properties", file, findings);
  }
  return { properties, execution };
}

function validateRandomness(root, file, findings, properties, edition) {
  if (edition !== "1.4") return;
  if (!properties.has("randomized")) {
    if (Object.hasOwn(root, "randomness")) {
      findings.error(
        "forbidden-field",
        file,
        "randomness",
        "randomness is permitted only when classification.properties includes 'randomized'.",
      );
    }
    return;
  }
  const table = tableValue(root, "randomness", "", findings, file, true);
  if (table === null) return;
  checkKeys(table, "randomness", findings, file, randomnessKeys, randomnessKeys);
  const resultCorrectness = enumValue(
    table,
    "result_correctness",
    "randomness",
    findings,
    file,
    true,
    randomnessResultCorrectness,
  );
  enumArray(
    table,
    "randomness_phase",
    "randomness",
    findings,
    file,
    true,
    randomnessPhases,
  );
  enumValue(
    table,
    "runtime_guarantee",
    "randomness",
    findings,
    file,
    true,
    randomnessRuntimeGuarantees,
  );
  enumValue(
    table,
    "space_guarantee",
    "randomness",
    findings,
    file,
    true,
    randomnessSpaceGuarantees,
  );
  enumValue(
    table,
    "failure_detection",
    "randomness",
    findings,
    file,
    true,
    randomnessFailureDetection,
  );
  enumArray(
    table,
    "failure_recovery",
    "randomness",
    findings,
    file,
    true,
    randomnessFailureRecovery,
  );
  enumValue(
    table,
    "reproducibility",
    "randomness",
    findings,
    file,
    true,
    randomnessReproducibility,
  );
  enumValue(
    table,
    "error_configurability",
    "randomness",
    findings,
    file,
    true,
    randomnessErrorConfigurability,
  );
  if (resultCorrectness === "exact" && properties.has("approximate")) {
    findings.error(
      "classification-conflict",
      file,
      "randomness/result_correctness",
      "result_correctness 'exact' conflicts with classification.properties 'approximate'.",
    );
  }
  if (
    resultCorrectness !== null &&
    resultCorrectness !== "exact" &&
    properties.has("exact")
  ) {
    findings.error(
      "classification-conflict",
      file,
      "randomness/result_correctness",
      `result_correctness '${resultCorrectness}' conflicts with classification.properties 'exact'.`,
    );
  }
}

function validateDiscoveryAndCapabilities(root, file, findings) {
  if (Object.hasOwn(root, "discovery")) {
    const discovery = tableValue(root, "discovery", "", findings, file, false);
    if (discovery !== null) {
      const keys = ["problems", "search_terms", "common_applications"];
      checkKeys(discovery, "discovery", findings, file, keys, []);
      if (Object.keys(discovery).length === 0) {
        findings.error(
          "empty-table",
          file,
          "discovery",
          "discovery must contain at least one search phrase field.",
        );
      }
      for (const key of keys) {
        if (Object.hasOwn(discovery, key)) {
          lineArray(discovery, key, "discovery", findings, file, false);
        }
      }
    }
  }
  if (Object.hasOwn(root, "capabilities")) {
    const capabilities = root.capabilities;
    if (!isTomlTable(capabilities)) {
      findings.error(
        "invalid-type",
        file,
        "capabilities",
        "'capabilities' must be a table mapping names to boolean flags.",
      );
      return;
    }
    const keys = Object.keys(capabilities);
    if (keys.length === 0) {
      findings.error(
        "empty-table",
        file,
        "capabilities",
        "capabilities must contain at least one entry.",
      );
    }
    for (const key of keys) {
      const path = `capabilities/${key}`;
      if (key.length < 1 || key.length > 64 || !CAPABILITY_KEY_PATTERN.test(key)) {
        findings.error(
          "invalid-capability-key",
          file,
          path,
          "Capability names must be 1-64 characters matching [a-z][a-z0-9]*(_[a-z0-9]+)*.",
          { actual: key },
        );
      }
      if (typeof capabilities[key] !== "boolean") {
        findings.error(
          "invalid-type",
          file,
          path,
          "Capability values must be boolean flags.",
        );
      }
    }
  }
}

function validateAssessmentAndRelations(root, file, findings, edition, identity) {
  const sourceRefs = new Set();
  const assessment = tableValue(root, "assessment", "", findings, file, true);
  let supersession = null;
  if (assessment !== null) {
    checkKeys(assessment, "assessment", findings, file, assessmentKeys, assessmentRequired);
    for (const key of ["applications", "avoid", "strengths", "drawbacks", "failure_modes"]) {
      textArray(assessment, key, "assessment", findings, file, true);
    }
    enumValue(assessment, "implementation", "assessment", findings, file, true, implementations);
    stringValue(assessment, "difficulty_reason", "assessment", findings, file, true);
    supersession = enumValue(
      assessment,
      "supersession",
      "assessment",
      findings,
      file,
      true,
      supersessions,
    );
    if (Object.hasOwn(assessment, "selection_advice")) {
      stringValue(assessment, "selection_advice", "assessment", findings, file, false);
    }
    if (Object.hasOwn(assessment, "prerequisites")) {
      idArray(assessment, "prerequisites", "assessment", findings, file, false);
    }
    if (Object.hasOwn(assessment, "maintenance")) {
      enumValue(
        assessment,
        "maintenance",
        "assessment",
        findings,
        file,
        false,
        maintenanceValues,
      );
    }
    if (Object.hasOwn(assessment, "portability")) {
      stringValue(assessment, "portability", "assessment", findings, file, false);
    }
  }

  const records = recordArray(root, "relations", "", findings, file, false) ?? [];
  const seen = new Set();
  const seenEntry = new Set();
  const supportsDiscovery = edition === "1.2" || edition === "1.3" || edition === "1.4";
  const allowedRelationKinds = supportsDiscovery ? relationKinds12 : relationKinds;
  let supersededByCount = 0;
  let index = 0;
  for (const relation of records) {
    const path = `relations/${index}`;
    checkKeys(relation, path, findings, file, relationKeys, relationRequired);
    const kind = enumValue(
      relation,
      "kind",
      path,
      findings,
      file,
      true,
      allowedRelationKinds,
    );
    const target = stringValue(relation, "target", path, findings, file, true, true);
    stringValue(relation, "reason", path, findings, file, true);
    if (Object.hasOwn(relation, "conditions")) {
      stringValue(relation, "conditions", path, findings, file, false);
    }
    let entry = null;
    if (Object.hasOwn(relation, "entry")) {
      entry = stringValue(relation, "entry", path, findings, file, false, true);
      if (entry !== null && !isId(entry)) {
        findings.error("invalid-id", file, `${path}/entry`, "relation entry must be a valid ID.");
      }
      if (entry !== null && entry === identity.id) {
        findings.error(
          "self-relation",
          file,
          `${path}/entry`,
          "A relation entry must identify another method, not spec.id.",
        );
      }
      if (Object.hasOwn(relation, "version")) {
        const rv = stringValue(relation, "version", path, findings, file, false, true);
        if (rv !== null && !isVersion(rv)) {
          findings.error(
            "invalid-version",
            file,
            `${path}/version`,
            "relation version is invalid.",
          );
        }
      }
    } else if (Object.hasOwn(relation, "version")) {
      findings.error(
        "forbidden-field",
        file,
        `${path}/version`,
        "A relation version is permitted only with an entry link.",
      );
    }
    if (kind === "superseded-by") {
      supersededByCount += 1;
    }
    if (kind === "superseded-by" || kind === "supersedes") {
      if (!Object.hasOwn(relation, "conditions")) {
        findings.error(
          "missing-field",
          file,
          `${path}/conditions`,
          `A ${kind} relation requires conditions.`,
        );
      }
    }
    if (
      kind !== null &&
      entry !== null &&
      supportsDiscovery &&
      !addUnique(seenEntry, `${kind}\u0000${entry}`)
    ) {
      findings.error(
        "duplicate-relation",
        file,
        path,
        "Duplicate relation kind and entry pair.",
      );
    }
    if (
      kind !== null &&
      target !== null &&
      !addUnique(seen, `${kind}\u0000${target}`)
    ) {
      findings.error("duplicate-relation", file, path, "Duplicate relation kind and target pair.");
    }
    if (supportsDiscovery && kind === "compared-with" && !Object.hasOwn(relation, "sources")) {
      findings.error(
        "missing-field",
        file,
        `${path}/sources`,
        "A compared-with relation requires at least one source reference.",
      );
    }
    if (Object.hasOwn(relation, "sources")) {
      const refs = idArray(relation, "sources", path, findings, file, false) ?? [];
      for (const reference of refs) sourceRefs.add(reference);
    }
    index += 1;
  }
  if ((supersession === "partial" || supersession === "general") && supersededByCount === 0) {
    findings.error(
      "missing-successor",
      file,
      "assessment/supersession",
      "A partial or general supersession requires a successor relation.",
    );
  }
  if ((supersession === "unknown" || supersession === "none-known") && supersededByCount > 0) {
    findings.error(
      "unexpected-successor",
      file,
      "assessment/supersession",
      "A successor relation conflicts with the declared supersession value.",
    );
  }
  return sourceRefs;
}

function requireText(table, key, path, file, findings) {
  if (!Object.hasOwn(table, key)) {
    findings.error(
      "missing-field",
      file,
      `${path}/${key}`,
      `Missing required field '${key}' for the declared classification.`,
    );
  } else {
    stringValue(table, key, path, findings, file, true);
  }
}

function validateContract(root, file, findings, properties, execution) {
  const contract = tableValue(root, "contract", "", findings, file, true);
  if (contract === null) return;
  checkKeys(contract, "contract", findings, file, contractKeys, contractRequired);
  stringValue(contract, "inputs", "contract", findings, file, true);
  stringValue(contract, "outputs", "contract", findings, file, true);
  const preconditions = textArray(contract, "preconditions", "contract", findings, file, true);
  textArray(contract, "postconditions", "contract", findings, file, true);
  const errors = textArray(contract, "errors", "contract", findings, file, true);
  textArray(contract, "edge_cases", "contract", findings, file, true);
  const freedom = textArray(contract, "freedom", "contract", findings, file, true);
  for (const [key, values] of [
    ["preconditions", preconditions],
    ["errors", errors],
    ["freedom", freedom],
  ]) {
    if (values !== null && values.includes("none") && values.length > 1) {
      findings.error(
        "invalid-none",
        file,
        `contract/${key}`,
        "The literal string 'none' may appear only as the sole value of this array.",
      );
    }
  }
  if (properties.has("randomized")) requireText(contract, "randomness", "contract", file, findings);
  else if (Object.hasOwn(contract, "randomness")) {
    findings.error(
      "forbidden-field",
      file,
      "contract/randomness",
      "contract.randomness is permitted only when classification.properties includes 'randomized'.",
    );
  }
  if (properties.has("approximate")) requireText(contract, "accuracy", "contract", file, findings);
  else if (Object.hasOwn(contract, "accuracy")) {
    findings.error(
      "forbidden-field",
      file,
      "contract/accuracy",
      "contract.accuracy is permitted only when classification.properties includes 'approximate'.",
    );
  }
  if (execution.some((value) => value === "concurrent" || value === "distributed" || value === "parallel")) {
    requireText(contract, "concurrency", "contract", file, findings);
  } else if (Object.hasOwn(contract, "concurrency")) {
    stringValue(contract, "concurrency", "contract", findings, file, false);
  }
  if (properties.has("persistent")) requireText(contract, "persistence", "contract", file, findings);
  else if (Object.hasOwn(contract, "persistence")) {
    stringValue(contract, "persistence", "contract", findings, file, false);
  }
}

function compareNumeric(left, right) {
  if (typeof left === "bigint" && typeof right === "bigint") {
    return left < right ? -1 : left > right ? 1 : 0;
  }
  if (typeof left === "number" && typeof right === "number") {
    return left < right ? -1 : left > right ? 1 : 0;
  }
  const integer = typeof left === "bigint" ? left : right;
  const real = typeof left === "number" ? left : right;
  let comparison;
  if (Number.isInteger(real)) {
    const exact = BigInt(real);
    comparison = integer < exact ? -1 : integer > exact ? 1 : 0;
  } else {
    const truncated = Math.trunc(real);
    const exact = BigInt(truncated);
    if (integer !== exact) comparison = integer < exact ? -1 : 1;
    else comparison = real > truncated ? -1 : 1;
  }
  return typeof left === "bigint" ? comparison : -comparison;
}

function isSignedInt64(value) {
  return typeof value === "bigint" && value >= MIN_LONG && value <= MAX_LONG;
}

function boundsValue(parameter, key, path, type, findings, file) {
  if (!Object.hasOwn(parameter, key)) return null;
  const raw = parameter[key];
  if (type === "integer") {
    if (typeof raw !== "bigint") {
      findings.error(
        "invalid-type",
        file,
        `${path}/${key}`,
        "An integer parameter bound must be an integer.",
      );
      return null;
    }
    if (!isSignedInt64(raw)) {
      findings.error("out-of-range", file, `${path}/${key}`, "Integer bound exceeds signed 64-bit range.");
      return null;
    }
    return raw;
  }
  if (typeof raw === "bigint") {
    if (!isSignedInt64(raw)) {
      findings.error("out-of-range", file, `${path}/${key}`, "Numeric bound exceeds signed 64-bit range.");
      return null;
    }
    return raw;
  }
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  findings.error(
    "invalid-type",
    file,
    `${path}/${key}`,
    "A real parameter bound must be a finite number.",
  );
  return null;
}

function validateParameterDefault(parameter, type, bounds, path, file, findings) {
  if (!Object.hasOwn(parameter, "default")) return;
  const raw = parameter.default;
  let valid = true;
  if (type === "integer") valid = typeof raw === "bigint";
  else if (type === "real") {
    valid = typeof raw === "bigint" || (typeof raw === "number" && Number.isFinite(raw));
  } else if (type === "boolean") valid = typeof raw === "boolean";
  else if (type === "choice") valid = typeof raw === "string";
  else if (type === "string") valid = typeof raw === "string" && isText(raw);
  if (!valid) {
    findings.error(
      "invalid-type",
      file,
      `${path}/default`,
      "Parameter default does not match the declared type.",
    );
    return;
  }
  if (type === "integer" || type === "real") {
    if (typeof raw === "bigint" && !isSignedInt64(raw)) {
      findings.error(
        "out-of-range",
        file,
        `${path}/default`,
        "Default exceeds signed 64-bit range.",
      );
      return;
    }
  }
  if (type !== "integer" && type !== "real") return;
  if (bounds.min !== null) {
    const comparison = compareNumeric(raw, bounds.min);
    if (comparison < 0 || (bounds.minOpen && comparison === 0)) {
      findings.error(
        "out-of-range",
        file,
        `${path}/default`,
        "Default is below the permitted minimum.",
      );
    }
  }
  if (bounds.max !== null) {
    const comparison = compareNumeric(raw, bounds.max);
    if (comparison > 0 || (bounds.maxOpen && comparison === 0)) {
      findings.error(
        "out-of-range",
        file,
        `${path}/default`,
        "Default exceeds the permitted maximum.",
      );
    }
  }
}

function validateParameters(root, file, findings) {
  const records = recordArray(root, "parameters", "", findings, file, false);
  if (records === null) return;
  const seen = new Set();
  for (let index = 0; index < records.length; index += 1) {
    const parameter = records[index];
    const path = `parameters/${index}`;
    checkKeys(parameter, path, findings, file, parameterKeys, parameterRequired);
    const id = stringValue(parameter, "id", path, findings, file, true, true);
    if (id !== null) {
      if (!isId(id)) {
        findings.error(
          "duplicate-id",
          file,
          `${path}/id`,
          "Parameter id is invalid or duplicated.",
        );
      } else if (!addUnique(seen, id)) {
        findings.error(
          "duplicate-id",
          file,
          `${path}/id`,
          "Parameter id is invalid or duplicated.",
        );
      }
    }
    const type = enumValue(parameter, "type", path, findings, file, true, parameterTypes);
    stringValue(parameter, "meaning", path, findings, file, true);
    if (Object.hasOwn(parameter, "guidance")) {
      stringValue(parameter, "guidance", path, findings, file, false);
    }
    if (type === "integer" || type === "real") {
      const bounds = {
        min: boundsValue(parameter, "min", path, type, findings, file),
        max: boundsValue(parameter, "max", path, type, findings, file),
        minOpen:
          Object.hasOwn(parameter, "min_open")
            ? boolValue(parameter, "min_open", path, findings, file, false) === true
            : false,
        maxOpen:
          Object.hasOwn(parameter, "max_open")
            ? boolValue(parameter, "max_open", path, findings, file, false) === true
            : false,
      };
      if (Object.hasOwn(parameter, "min_open") && !Object.hasOwn(parameter, "min")) {
        findings.error(
          "forbidden-field",
          file,
          `${path}/min_open`,
          "min_open is allowed only with min.",
        );
      }
      if (Object.hasOwn(parameter, "max_open") && !Object.hasOwn(parameter, "max")) {
        findings.error(
          "forbidden-field",
          file,
          `${path}/max_open`,
          "max_open is allowed only with max.",
        );
      }
      if (type === "integer") {
        let reliable = true;
        let low = MIN_LONG;
        let high = MAX_LONG;
        if (Object.hasOwn(parameter, "min")) {
          if (bounds.min === null) reliable = false;
          else {
            low = bounds.min;
            if (bounds.minOpen) low += 1n;
          }
        }
        if (Object.hasOwn(parameter, "max")) {
          if (bounds.max === null) reliable = false;
          else {
            high = bounds.max;
            if (bounds.maxOpen) high -= 1n;
          }
        }
        if (reliable && low > high) {
          findings.error(
            "empty-interval",
            file,
            path,
            "Parameter bounds describe an empty interval.",
          );
        }
      } else if (bounds.min !== null && bounds.max !== null) {
        const comparison = compareNumeric(bounds.min, bounds.max);
        if (
          comparison > 0 ||
          (comparison === 0 && (bounds.minOpen || bounds.maxOpen))
        ) {
          findings.error(
            "empty-interval",
            file,
            path,
            "Parameter bounds describe an empty interval.",
          );
        }
      }
      if (Object.hasOwn(parameter, "default")) {
        validateParameterDefault(parameter, type, bounds, path, file, findings);
      }
    } else {
      for (const key of ["min", "max", "min_open", "max_open"]) {
        if (Object.hasOwn(parameter, key)) {
          findings.error(
            "forbidden-field",
            file,
            `${path}/${key}`,
            `'${key}' is permitted only for numeric parameters.`,
          );
        }
      }
      if (type === "choice") {
        const choices = lineArray(parameter, "choices", path, findings, file, true);
        if (choices !== null && choices.length < 2) {
          findings.error(
            "invalid-length",
            file,
            `${path}/choices`,
            "A choice parameter requires at least two choices.",
          );
        }
        if (
          Object.hasOwn(parameter, "default") &&
          choices !== null &&
          typeof parameter.default === "string" &&
          !choices.includes(parameter.default)
        ) {
          findings.error(
            "invalid-value",
            file,
            `${path}/default`,
            "Default is not one of the declared choices.",
          );
        }
      } else if (Object.hasOwn(parameter, "choices")) {
        findings.error(
          "forbidden-field",
          file,
          `${path}/choices`,
          "choices is permitted only for choice parameters.",
        );
      }
      validateParameterDefault(parameter, type ?? "", boundsEmpty(), path, file, findings);
    }
  }
}

function boundsEmpty() {
  return { min: null, max: null, minOpen: false, maxOpen: false };
}

function validateMethodAndInvariants(root, file, findings) {
  const method = tableValue(root, "method", "", findings, file, true);
  if (method !== null) {
    checkKeys(method, "method", findings, file, methodKeys, methodRequired);
    stringValue(method, "state", "method", findings, file, true);
    stringValue(method, "steps", "method", findings, file, true);
    stringValue(method, "correctness", "method", findings, file, true);
    textArray(method, "pitfalls", "method", findings, file, true);
    if (Object.hasOwn(method, "optimizations")) {
      textArray(method, "optimizations", "method", findings, file, false);
    }
    if (Object.hasOwn(method, "implementation_notes")) {
      textArray(method, "implementation_notes", "method", findings, file, false);
    }
    if (Object.hasOwn(method, "example")) {
      stringValue(method, "example", "method", findings, file, false);
    }
  }

  const invariants = recordArray(root, "invariants", "", findings, file, true) ?? [];
  const invariantIds = new Set();
  for (let index = 0; index < invariants.length; index += 1) {
    const item = invariants[index];
    const path = `invariants/${index}`;
    checkKeys(item, path, findings, file, invariantKeys, invariantKeys);
    const id = stringValue(item, "id", path, findings, file, true, true);
    if (id !== null) {
      if (!isId(id)) {
        findings.error(
          "duplicate-id",
          file,
          `${path}/id`,
          "Invariant id is invalid or duplicated.",
        );
      } else if (!addUnique(invariantIds, id)) {
        findings.error(
          "duplicate-id",
          file,
          `${path}/id`,
          "Invariant id is invalid or duplicated.",
        );
      }
    }
    stringValue(item, "statement", path, findings, file, true);
    stringValue(item, "when", path, findings, file, true);
  }

  const operations = recordArray(root, "operations", "", findings, file, true) ?? [];
  const operationIds = new Set();
  for (let index = 0; index < operations.length; index += 1) {
    const item = operations[index];
    const id = stringValue(item, "id", `operations/${index}`, findings, file, true, true);
    if (id !== null) {
      if (!isId(id)) {
        findings.error(
          "duplicate-id",
          file,
          `operations/${index}/id`,
          "Operation id is invalid or duplicated.",
        );
      } else if (!addUnique(operationIds, id)) {
        findings.error(
          "duplicate-id",
          file,
          `operations/${index}/id`,
          "Operation id is invalid or duplicated.",
        );
      }
    }
  }
  return { invariantIds, operationIds };
}

function validateOperations(root, file, findings, invariantIds) {
  const operations = recordArray(root, "operations", "", findings, file, true) ?? [];
  const referenced = new Set();
  for (let index = 0; index < operations.length; index += 1) {
    const item = operations[index];
    const path = `operations/${index}`;
    checkKeys(item, path, findings, file, operationKeys, operationRequired);
    stringValue(item, "behavior", path, findings, file, true);
    const refs = idArray(item, "invariants", path, findings, file, true) ?? [];
    for (const reference of refs) {
      if (!invariantIds.has(reference)) {
        findings.error(
          "unresolved-reference",
          file,
          `${path}/invariants`,
          `Unknown invariant '${reference}'.`,
        );
      } else {
        referenced.add(reference);
      }
    }
    if (Object.hasOwn(item, "steps")) {
      stringValue(item, "steps", path, findings, file, false);
    }
    if (Object.hasOwn(item, "errors")) {
      textArray(item, "errors", path, findings, file, false);
    }
  }
  for (const id of invariantIds) {
    if (!referenced.has(id)) {
      findings.error(
        "unreferenced-invariant",
        file,
        "invariants",
        `Invariant '${id}' is not referenced by any operation.`,
      );
    }
  }
}

function validateComplexityAndCosts(root, file, findings, operationIds) {
  const complexity = tableValue(root, "complexity", "", findings, file, true);
  if (complexity !== null) {
    checkKeys(complexity, "complexity", findings, file, complexityKeys, complexityKeys);
    const symbols = lineArray(complexity, "symbols", "complexity", findings, file, true);
    if (symbols !== null && symbols.includes("constant") && symbols.length !== 1) {
      findings.error(
        "invalid-symbols",
        file,
        "complexity/symbols",
        "The phrase 'constant' in symbols is reserved for a singleton array.",
      );
    }
    stringValue(complexity, "model", "complexity", findings, file, true);
    stringValue(complexity, "space", "complexity", findings, file, true);
    stringValue(complexity, "reason", "complexity", findings, file, true);
  }
  const costs = recordArray(root, "costs", "", findings, file, true) ?? [];
  const costOps = new Set();
  for (let index = 0; index < costs.length; index += 1) {
    const item = costs[index];
    const path = `costs/${index}`;
    checkKeys(item, path, findings, file, costKeys, costRequired);
    const operation = stringValue(item, "operation", path, findings, file, true, true);
    if (operation !== null && !operationIds.has(operation)) {
      findings.error(
        "unresolved-reference",
        file,
        `${path}/operation`,
        `Unknown operation '${operation}'.`,
      );
    }
    if (operation !== null && !addUnique(costOps, operation)) {
      findings.error(
        "duplicate-operation-cost",
        file,
        `${path}/operation`,
        `Duplicate cost record for operation '${operation}'.`,
      );
    }
    stringValue(item, "worst", path, findings, file, true, true);
    stringValue(item, "typical", path, findings, file, true);
    if (Object.hasOwn(item, "best")) {
      stringValue(item, "best", path, findings, file, false, true);
    }
    for (const key of ["expected", "amortized", "auxiliary", "io"]) {
      if (Object.hasOwn(item, key)) {
        stringValue(item, key, path, findings, file, false);
      }
    }
  }
  for (const operation of operationIds) {
    if (!costOps.has(operation)) {
      findings.error(
        "missing-cost",
        file,
        "costs",
        `Missing cost record for operation '${operation}'.`,
      );
    }
  }
}

function performanceRecords(root) {
  const raw = root.performance;
  return Array.isArray(raw) ? raw.filter(isTomlTable) : [];
}

function validatePerformance(root, file, findings, operationIds, sourceRefs) {
  const records = recordArray(root, "performance", "", findings, file, true) ?? [];
  const scenarioIds = new Set();
  const coveredOps = new Set();
  for (let index = 0; index < records.length; index += 1) {
    const scenario = records[index];
    const path = `performance/${index}`;
    checkKeys(scenario, path, findings, file, performanceKeys, performanceRequired);
    const id = stringValue(scenario, "id", path, findings, file, true, true);
    if (id !== null) {
      if (!isId(id)) {
        findings.error(
          "duplicate-id",
          file,
          `${path}/id`,
          "Scenario id is invalid or duplicated.",
        );
      } else if (!addUnique(scenarioIds, id)) {
        findings.error(
          "duplicate-id",
          file,
          `${path}/id`,
          "Scenario id is invalid or duplicated.",
        );
      }
    }
    const operation = stringValue(scenario, "operation", path, findings, file, true, true);
    if (operation !== null) {
      if (!operationIds.has(operation)) {
        findings.error(
          "unresolved-reference",
          file,
          `${path}/operation`,
          `Unknown operation '${operation}'.`,
        );
      } else {
        coveredOps.add(operation);
      }
    }
    const basis = enumValue(scenario, "basis", path, findings, file, true, performanceBases);
    for (const key of [
      "workload",
      "environment",
      "expectation",
      "sensitivity",
      "comparison",
      "evidence",
      "limitations",
    ]) {
      stringValue(scenario, key, path, findings, file, true);
    }
    textArray(scenario, "bottlenecks", path, findings, file, true);
    if (Object.hasOwn(scenario, "sources")) {
      const refs = idArray(scenario, "sources", path, findings, file, false) ?? [];
      for (const reference of refs) sourceRefs.add(reference);
    } else if (basis === "published") {
      findings.error(
        "missing-field",
        file,
        `${path}/sources`,
        "Published scenarios require at least one source reference.",
      );
    }
    if (Object.hasOwn(scenario, "implementation")) {
      stringValue(scenario, "implementation", path, findings, file, false, true);
    }
    if (Object.hasOwn(scenario, "protocol")) {
      stringValue(scenario, "protocol", path, findings, file, false);
    }
    if (Object.hasOwn(scenario, "runs")) {
      intValue(scenario, "runs", path, findings, file, false, 1n, MAX_LONG);
    }
    if (Object.hasOwn(scenario, "date")) {
      const spec = root.spec;
      const notAfter =
        isTomlTable(spec) && typeof spec.updated === "string" ? spec.updated : null;
      dateValue(scenario, "date", path, findings, file, false, notAfter);
    }
    if (basis === "measured") {
      for (const key of ["implementation", "protocol", "runs", "date"]) {
        if (!Object.hasOwn(scenario, key)) {
          findings.error(
            "missing-field",
            file,
            `${path}/${key}`,
            `Measured scenarios require '${key}'.`,
          );
        }
      }
    }
    if (basis !== "measured" && basis !== "published") {
      for (const key of ["runs", "date"]) {
        if (Object.hasOwn(scenario, key)) {
          findings.error(
            "forbidden-field",
            file,
            `${path}/${key}`,
            `'${key}' is forbidden for basis '${basis ?? ""}'.`,
          );
        }
      }
    }
  }
  for (const operation of operationIds) {
    if (!coveredOps.has(operation)) {
      findings.error(
        "missing-performance",
        file,
        "performance",
        `Missing practical assessment for operation '${operation}'.`,
      );
    }
  }
}

function numberValue(table, key, path, findings, file, required) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const raw = table[key];
  if (typeof raw === "bigint") {
    if (!isSignedInt64(raw)) {
      findings.error("out-of-range", file, `${path}/${key}`, `'${key}' exceeds signed 64-bit range.`);
      return null;
    }
    return raw;
  }
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  findings.error(
    "invalid-type",
    file,
    `${path}/${key}`,
    `'${key}' must be a finite number (boolean values are not numbers).`,
  );
  return null;
}

function checkMetricValue(metric, value, path, file, findings) {
  if (metric === null || value === null) return;
  if (compareNumeric(value, 0n) < 0) {
    findings.error("negative-observation", file, path, "Observation values must be nonnegative.");
  }
  if (metric === "speedup" && compareNumeric(value, 0n) <= 0) {
    findings.error("invalid-speedup", file, path, "Speedup must be positive.");
  }
  if (metric === "error-rate" && compareNumeric(value, 1n) > 0) {
    findings.error("invalid-error-rate", file, path, "Error fractions must lie in [0,1].");
  }
}

function validateObservationRecord(observation, path, findings, file) {
  checkKeys(observation, path, findings, file, observationKeys, observationRequired);
  const scenario = stringValue(observation, "scenario", path, findings, file, true, true);
  const metric = enumValue(observation, "metric", path, findings, file, true, metrics);
  const unit = enumValue(observation, "unit", path, findings, file, true, unitValues);
  if (
    metric !== null &&
    unit !== null &&
    !metricUnits[metric].includes(unit)
  ) {
    findings.error(
      "incompatible-unit",
      file,
      `${path}/unit`,
      `Unit '${unit}' is not valid for metric '${metric}'.`,
    );
  }
  const statistic = enumValue(observation, "statistic", path, findings, file, true, statistics);
  if (statistic === "capacity" && metric !== "memory" && metric !== "storage") {
    findings.error(
      "invalid-capacity",
      file,
      `${path}/statistic`,
      "Capacity is allowed only for memory or storage metrics.",
    );
  }
  stringValue(observation, "scope", path, findings, file, true);
  const hasValue = Object.hasOwn(observation, "value");
  const hasLow = Object.hasOwn(observation, "low");
  const hasHigh = Object.hasOwn(observation, "high");
  if (statistic === "range") {
    if (!hasLow || !hasHigh || hasValue) {
      findings.error(
        "exclusive-fields",
        file,
        path,
        "Range observations require low and high and forbid value.",
      );
    }
    const low = numberValue(observation, "low", path, findings, file, false);
    const high = numberValue(observation, "high", path, findings, file, false);
    checkMetricValue(metric, low, `${path}/low`, file, findings);
    checkMetricValue(metric, high, `${path}/high`, file, findings);
    if (low !== null && high !== null && compareNumeric(high, low) < 0) {
      findings.error(
        "reversed-interval",
        file,
        path,
        "Observation high endpoint is below low.",
      );
    }
  } else if (!hasValue || hasLow || hasHigh) {
    findings.error(
      "exclusive-fields",
      file,
      path,
      "Scalar observations require value and forbid low and high.",
    );
  } else {
    checkMetricValue(
      metric,
      numberValue(observation, "value", path, findings, file, false),
      `${path}/value`,
      file,
      findings,
    );
  }
  if (Object.hasOwn(observation, "samples")) {
    const samples = intValue(observation, "samples", path, findings, file, false, 1n, MAX_LONG);
    if (
      (statistic === "median" ||
        statistic === "p90" ||
        statistic === "p95" ||
        statistic === "p99") &&
      samples === 1n
    ) {
      findings.error(
        "insufficient-samples",
        file,
        `${path}/samples`,
        "Median and percentile statistics require at least two samples.",
      );
    }
    if (statistic === "single" && samples !== null && samples !== 1n) {
      findings.error(
        "invalid-samples",
        file,
        `${path}/samples`,
        "Single observations may report only one sample.",
      );
    }
  }
  const scope = typeof observation.scope === "string" ? observation.scope : "";
  const tuple = [
    scenario ?? "",
    metric ?? "",
    unit ?? "",
    statistic ?? "",
    scope,
  ].join("\u0000");
  return { scenario, tuple };
}

function validateObservations(root, file, findings) {
  const rootHas = Object.hasOwn(root, "observations");
  const records = recordArray(root, "observations", "", findings, file, false) ?? [];
  const observationsByScenario = new Map();
  const seen = new Set();
  let index = 0;
  for (const observation of records) {
    const path = `observations/${index}`;
    const { scenario, tuple } = validateObservationRecord(observation, path, findings, file);
    if (!addUnique(seen, tuple)) {
      findings.error("duplicate-observation", file, path, "Duplicate observation tuple.");
    }
    if (scenario !== null) {
      observationsByScenario.set(scenario, (observationsByScenario.get(scenario) ?? 0) + 1);
    }
    index += 1;
  }

  const performance = performanceRecords(root);
  let performanceIndex = 0;
  for (const scenario of performance) {
    const id = typeof scenario.id === "string" ? scenario.id : null;
    const basis = typeof scenario.basis === "string" ? scenario.basis : null;
    if (id !== null) {
      const count = observationsByScenario.get(id) ?? 0;
      if ((basis === "measured" || basis === "published") && count === 0) {
        findings.error(
          "missing-observation",
          file,
          `performance/${performanceIndex}`,
          `A ${basis} scenario requires at least one observation.`,
        );
      }
      if (basis === "judgment" && count > 0) {
        findings.error(
          "forbidden-observation",
          file,
          `performance/${performanceIndex}`,
          "Judgment scenarios cannot carry numeric observations.",
        );
      }
    }
    performanceIndex += 1;
  }
  const known = new Set(
    performance
      .map((scenario) => (typeof scenario.id === "string" ? scenario.id : null))
      .filter((id) => id !== null),
  );
  let observationIndex = 0;
  for (const observation of records) {
    const scenario = typeof observation.scenario === "string" ? observation.scenario : null;
    if (scenario !== null && !known.has(scenario)) {
      findings.error(
        "unresolved-reference",
        file,
        `observations/${observationIndex}/scenario`,
        `Unknown scenario '${scenario}'.`,
      );
    }
    observationIndex += 1;
  }
  if (
    !rootHas &&
    performance.some(
      (scenario) => scenario.basis === "measured" || scenario.basis === "published",
    )
  ) {
    findings.error(
      "missing-observation",
      file,
      "observations",
      "Measured or published scenarios require observations.",
    );
  }
}

function validateJsonText(table, key, path, file, findings) {
  const text = stringValue(table, key, path, findings, file, true);
  if (text === null) return;
  let issues;
  try {
    issues = inspectJson(text);
  } catch (error) {
    if (!(error instanceof JsonSyntaxError)) throw error;
    findings.error("invalid-fixture-json", file, `${path}/${key}`, error.message);
    return;
  }
  for (const issue of issues) {
    findings.error(issue.code, file, `${path}/${key}`, issue.message);
  }
}

function validateChecksAndCases(
  root,
  file,
  findings,
  operationIds,
  invariantIds,
  properties,
  execution,
) {
  const cases = recordArray(root, "cases", "", findings, file, false) ?? [];
  const caseOps = new Map();
  for (let index = 0; index < cases.length; index += 1) {
    const item = cases[index];
    const path = `cases/${index}`;
    checkKeys(item, path, findings, file, caseKeys, caseRequired);
    const id = stringValue(item, "id", path, findings, file, true, true);
    if (id !== null && (!isId(id) || caseOps.has(id))) {
      findings.error("duplicate-id", file, `${path}/id`, "Case id is invalid or duplicated.");
    }
    const operation = stringValue(item, "operation", path, findings, file, true, true);
    if (operation !== null) {
      if (!operationIds.has(operation)) {
        findings.error(
          "unresolved-reference",
          file,
          `${path}/operation`,
          `Unknown operation '${operation}'.`,
        );
      }
      if (id !== null) caseOps.set(id, operation);
    }
    validateJsonText(item, "input", path, file, findings);
    const hasExpected = Object.hasOwn(item, "expected");
    const hasError = Object.hasOwn(item, "error");
    if (hasExpected === hasError) {
      findings.error(
        "exclusive-fields",
        file,
        path,
        "A case requires exactly one of expected or error.",
      );
    }
    if (hasExpected) validateJsonText(item, "expected", path, file, findings);
    if (hasError) {
      const error = stringValue(item, "error", path, findings, file, false, true);
      if (error !== null && !isId(error)) {
        findings.error("invalid-id", file, `${path}/error`, "Case error must be a portable ID.");
      }
    }
    if (Object.hasOwn(item, "note")) {
      stringValue(item, "note", path, findings, file, false);
    }
  }

  const checks = recordArray(root, "checks", "", findings, file, true) ?? [];
  const seenChecks = new Set();
  const opsWithBehavioralCheck = new Set();
  const kinds = new Set();
  for (let index = 0; index < checks.length; index += 1) {
    const check = checks[index];
    const path = `checks/${index}`;
    checkKeys(check, path, findings, file, checkFieldKeys, checkFieldRequired);
    const id = stringValue(check, "id", path, findings, file, true, true);
    if (id !== null) {
      if (!isId(id)) {
        findings.error("duplicate-id", file, `${path}/id`, "Check id is invalid or duplicated.");
      } else if (!addUnique(seenChecks, id)) {
        findings.error("duplicate-id", file, `${path}/id`, "Check id is invalid or duplicated.");
      }
    }
    const opRefs = idArray(check, "operations", path, findings, file, true) ?? [];
    for (const operation of opRefs) {
      if (!operationIds.has(operation)) {
        findings.error(
          "unresolved-reference",
          file,
          `${path}/operations`,
          `Unknown operation '${operation}'.`,
        );
      }
    }
    const kind = enumValue(check, "kind", path, findings, file, true, checkKinds);
    if (kind !== null) kinds.add(kind);
    if (kind !== null && kind !== "review" && kind !== "benchmark") {
      for (const operation of opRefs.filter((value) => operationIds.has(value))) {
        opsWithBehavioralCheck.add(operation);
      }
    }
    stringValue(check, "procedure", path, findings, file, true);
    stringValue(check, "acceptance", path, findings, file, true);
    if (Object.hasOwn(check, "invariants")) {
      for (const invariant of idArray(check, "invariants", path, findings, file, false) ?? []) {
        if (!invariantIds.has(invariant)) {
          findings.error(
            "unresolved-reference",
            file,
            `${path}/invariants`,
            `Unknown invariant '${invariant}'.`,
          );
        }
      }
    }
    if (Object.hasOwn(check, "seed")) {
      intValue(check, "seed", path, findings, file, false, 0n, MAX_LONG);
    }
    if (kind === "example") {
      const caseRefs = idArray(check, "cases", path, findings, file, true) ?? [];
      for (const caseRef of caseRefs) {
        if (!caseOps.has(caseRef)) {
          findings.error(
            "unresolved-reference",
            file,
            `${path}/cases`,
            `Unknown case '${caseRef}'.`,
          );
        } else if (!opRefs.includes(caseOps.get(caseRef))) {
          findings.error(
            "case-operation-mismatch",
            file,
            `${path}/cases`,
            `Case '${caseRef}' concerns an operation not listed by this check.`,
          );
        }
      }
    } else if (Object.hasOwn(check, "cases")) {
      idArray(check, "cases", path, findings, file, false);
    }
  }
  for (const operation of operationIds) {
    if (!opsWithBehavioralCheck.has(operation)) {
      findings.error(
        "missing-behavioral-check",
        file,
        "checks",
        `Operation '${operation}' needs at least one check other than review or benchmark.`,
      );
    }
  }
  if (properties.has("randomized") && !kinds.has("statistical")) {
    findings.error(
      "missing-statistical-check",
      file,
      "checks",
      "Randomized methods require a statistical check.",
    );
  }
  if (
    properties.has("approximate") &&
    !kinds.has("statistical") &&
    !kinds.has("numerical")
  ) {
    findings.error(
      "missing-approximation-check",
      file,
      "checks",
      "Approximate methods require a statistical or numerical check.",
    );
  }
  if (
    execution.some(
      (value) => value === "concurrent" || value === "distributed" || value === "parallel",
    ) &&
    !kinds.has("concurrency")
  ) {
    findings.error(
      "missing-concurrency-check",
      file,
      "checks",
      "Concurrent, distributed or parallel methods require a concurrency check.",
    );
  }
}

function validateSources(root, file, findings, referenced) {
  const records = recordArray(root, "sources", "", findings, file, false) ?? [];
  const ids = new Set();
  for (let index = 0; index < records.length; index += 1) {
    const source = records[index];
    const path = `sources/${index}`;
    checkKeys(source, path, findings, file, sourceKeys, sourceRequired);
    const id = stringValue(source, "id", path, findings, file, true, true);
    if (id !== null) {
      if (!isId(id)) {
        findings.error("duplicate-id", file, `${path}/id`, "Source id is invalid or duplicated.");
      } else if (!addUnique(ids, id)) {
        findings.error("duplicate-id", file, `${path}/id`, "Source id is invalid or duplicated.");
      }
    }
    enumValue(source, "kind", path, findings, file, true, sourceKinds);
    stringValue(source, "title", path, findings, file, true, true);
    stringValue(source, "locator", path, findings, file, true, true);
    if (Object.hasOwn(source, "authors")) {
      lineArray(source, "authors", path, findings, file, false);
    }
    if (Object.hasOwn(source, "year")) {
      intValue(source, "year", path, findings, file, false, 1n, 9999n);
    }
    if (Object.hasOwn(source, "note")) {
      stringValue(source, "note", path, findings, file, false);
    }
  }
  for (const reference of referenced) {
    if (!ids.has(reference)) {
      findings.error(
        "unresolved-reference",
        file,
        "sources",
        `Unknown source reference '${reference}'.`,
      );
    }
  }
}

function validateReviews(root, file, findings, identity, edition) {
  const records = recordArray(root, "reviews", "", findings, file, false);
  const ids = new Set();
  const allChecks = Array.isArray(root.checks)
    ? new Set(
        root.checks
          .filter(isTomlTable)
          .map((check) => (typeof check.id === "string" ? check.id : null))
          .filter((id) => id !== null),
      )
    : new Set();
  let passingEditorialIndependent = 0;
  const passingReproductions = [];
  let anyFailed = false;
  for (let index = 0; index < (records?.length ?? 0); index += 1) {
    const review = records[index];
    const path = `reviews/${index}`;
    checkKeys(review, path, findings, file, reviewKeys, reviewRequired);
    const id = stringValue(review, "id", path, findings, file, true, true);
    if (id !== null) {
      if (!isId(id)) {
        findings.error("duplicate-id", file, `${path}/id`, "Review id is invalid or duplicated.");
      } else if (!addUnique(ids, id)) {
        findings.error("duplicate-id", file, `${path}/id`, "Review id is invalid or duplicated.");
      }
    }
    const kind = enumValue(review, "kind", path, findings, file, true, reviewKinds);
    const reviewer = stringValue(review, "reviewer", path, findings, file, true, true);
    dateValue(review, "date", path, findings, file, true, identity.updated);
    const result = enumValue(review, "result", path, findings, file, true, reviewResults);
    stringValue(review, "report", path, findings, file, true);
    const independent = boolValue(review, "independent", path, findings, file, true) === true;
    if (independent && reviewer !== null) {
      const spec = root.spec;
      const authors =
        isTomlTable(spec) && Array.isArray(spec.authors)
          ? new Set(spec.authors.filter((author) => typeof author === "string"))
          : new Set();
      if (authors.has(reviewer)) {
        findings.error(
          "not-independent",
          file,
          `${path}/reviewer`,
          "An independent reviewer must not be listed as an author.",
        );
      }
    }
    if (result === "fail") anyFailed = true;
    if (kind === "reproduction") {
      const implementation = stringValue(review, "implementation", path, findings, file, true, true);
      stringValue(review, "language", path, findings, file, true, true);
      const checkRefs = idArray(review, "checks", path, findings, file, true) ?? [];
      for (const checkRef of checkRefs) {
        if (!allChecks.has(checkRef)) {
          findings.error(
            "unresolved-reference",
            file,
            `${path}/checks`,
            `Unknown check '${checkRef}'.`,
          );
        }
      }
      if (result === "pass" && reviewer !== null && implementation !== null) {
        passingReproductions.push({
          reviewer,
          implementation,
          independent,
          checks: new Set(checkRefs),
        });
      }
    } else {
      for (const key of ["implementation", "language", "checks"]) {
        if (Object.hasOwn(review, key)) {
          findings.error(
            "forbidden-field",
            file,
            `${path}/${key}`,
            `'${key}' is permitted only for reproduction reviews.`,
          );
        }
      }
      if (kind === "editorial" && result === "pass" && independent) {
        passingEditorialIndependent += 1;
      }
    }
  }
  if (
    edition !== "1.3" &&
    edition !== "1.4" &&
    (identity.status === "reviewed" || identity.status === "reproduced")
  ) {
    if (passingEditorialIndependent === 0) {
      findings.error(
        "missing-review",
        file,
        "reviews",
        "Reviewed and reproduced releases require a passing independent editorial review.",
      );
    }
    if (anyFailed) {
      findings.error(
        "failed-review",
        file,
        "reviews",
        "A released status cannot carry a failed review for the current release.",
      );
    }
    if (identity.status === "reproduced") {
      const complete = passingReproductions.filter((reproduction) =>
        [...allChecks].every((check) => reproduction.checks.has(check)),
      );
      const distinctImplementations = new Set(
        complete.map((reproduction) => reproduction.implementation),
      ).size;
      if (distinctImplementations < 2 || !complete.some((reproduction) => reproduction.independent)) {
        findings.error(
          "missing-reproduction",
          file,
          "reviews",
          "Reproduced status requires two passing reproduction records with distinct implementations covering every check, at least one independent.",
        );
      }
    }
  }
}

export const SpecFileValidator = { validate };
