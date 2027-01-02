// Converts validated releases, catalog decisions and resolved routes into the website snapshot.
// Not responsible for validation, inventory policy or HTML rendering.
// Invoked by the CLI after every validation and inventory check has passed.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CatalogValidator } from "./catalog-validator.js";
import { Inventory } from "./inventory.js";
import { compareOrdinal } from "./ordering.js";

const SCHEMA_VERSION = 2;
const EXPORT_CONTRACT_REVISION = "website-design-1.4";
const DISCOVERY_SCHEMA = "1.0";
const INT32_MIN = -2147483648;
const INT32_MAX = 2147483647;

function parseVersionPart(part) {
  if (!/^[ \t]*[+-]?[0-9]+[ \t]*$/.test(part)) return 0;
  const value = Number(part.trim());
  if (!Number.isInteger(value) || value < INT32_MIN || value > INT32_MAX) return 0;
  return value;
}

function compareVersions(left, right) {
  const a = String(left ?? "")
    .split(".")
    .map(parseVersionPart);
  const b = String(right ?? "")
    .split(".")
    .map(parseVersionPart);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const av = index < a.length ? a[index] : 0;
    const bv = index < b.length ? b[index] : 0;
    if (av !== bv) return av < bv ? -1 : 1;
  }
  return compareOrdinal(left ?? "", right ?? "");
}

function escapePointerKey(key) {
  return key.replaceAll("~", "~0").replaceAll("/", "~1");
}

function toJson(value, pointer, integerPointers) {
  if (value === null) return null;
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "bigint") {
    integerPointers.push(pointer);
    return value.toString();
  }
  if (typeof value === "number") {
    if (Number.isFinite(value)) return value;
    if (Number.isNaN(value)) return "NaN";
    return value > 0 ? "Infinity" : "-Infinity";
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((item, index) =>
      toJson(item, `${pointer}/${index}`, integerPointers),
    );
  }
  if (typeof value === "object") {
    const result = {};
    for (const [key, item] of Object.entries(value)) {
      const escaped = escapePointerKey(key);
      result[escaped] = toJson(item, `${pointer}/${escaped}`, integerPointers);
    }
    return result;
  }
  return String(value);
}

function noticesNode(notices) {
  return notices.map((notice) => {
    const node = {
      version: notice.version,
      severity: notice.severity,
      date: notice.date,
      reason: notice.reason,
    };
    if (notice.replacementId !== null || notice.replacementVersion !== null) {
      const replacement = {};
      if (notice.replacementId !== null) replacement.id = notice.replacementId;
      if (notice.replacementVersion !== null) replacement.version = notice.replacementVersion;
      node.replacement = replacement;
    }
    return node;
  });
}

function resolveTasks(taxonomy, release) {
  const tasks = Array.isArray(release.raw.classification?.tasks)
    ? release.raw.classification.tasks.filter((task) => typeof task === "string")
    : [];
  return [...new Set(tasks.map((task) => taxonomy.resolveTask(task)))];
}

function buildReleaseNode(release, decisions, taxonomy) {
  const integerPointers = [];
  const document = toJson(release.raw, "", integerPointers);
  const effectiveStatus = CatalogValidator.effectiveStatus(release, decisions);
  const notices = CatalogValidator.noticesFor(release, decisions);
  const validation =
    release.identity.format === "1.3" || release.identity.format === "1.4"
      ? {
          independent_ai_review:
            typeof release.raw?.spec?.independent_ai_review === "string"
              ? release.raw.spec.independent_ai_review
              : "",
          human_review:
            typeof release.raw?.spec?.human_review === "string"
              ? release.raw.spec.human_review
              : "",
        }
      : {};
  return {
    id: release.identity.id,
    version: release.identity.version,
    format: release.identity.format,
    title: release.identity.title,
    status: release.identity.status,
    effectiveStatus,
    ...validation,
    updated: release.identity.updated,
    license: release.identity.license,
    canonicalUrl:
      release.identity.canonicalUrl ||
      `https://algspec.org${Inventory.publicPath(release.identity.id, release.identity.version)}`,
    canonicalUrlSuppliedByCatalog: release.identity.canonicalUrl === "",
    formatUrl: release.identity.formatUrl,
    sourcePath: release.sourcePath,
    fileName: release.identity.fileName,
    tomlPath: Inventory.publicPath(release.identity.id, release.identity.version),
    currentPagePath: `/specs/${release.identity.id}/`,
    releasePagePath: `/specs/${release.identity.id}/${release.identity.version}/`,
    bytes: release.bytes,
    sha256: release.sha256,
    notices: noticesNode(notices),
    integerPointers,
    resolvedTasks: taxonomy
      ? resolveTasks(taxonomy, release)
      : Array.isArray(release.raw.classification?.tasks)
        ? [...new Set(release.raw.classification.tasks.filter((task) => typeof task === "string"))]
        : [],
    document,
  };
}

function buildCatalogNode(decision, releases) {
  const idReleases = [...releases.values()].filter(
    (release) => release.identity.id === decision.id,
  );
  const selected =
    decision.recommendedVersion !== null
      ? decision.recommendedVersion
      : decision.previewVersion;
  const recommendation =
    decision.recommendedVersion !== null
      ? "recommended"
      : decision.previewVersion !== null
        ? "preview"
        : "none";
  const aliasTarget =
    decision.recommendedVersion === null
      ? null
      : Inventory.publicPath(decision.id, decision.recommendedVersion);
  const versions = idReleases
    .sort((left, right) =>
      -compareVersions(left.identity.version, right.identity.version),
    )
    .map((release) => release.identity.version);
  return {
    id: decision.id,
    recommendedVersion: decision.recommendedVersion,
    previewVersion: decision.previewVersion,
    selectedVersion: selected,
    recommendation,
    aliasPath: `/specs/${decision.id}.toml`,
    aliasTarget,
    releaseVersions: versions,
    notices: noticesNode(decision.notices),
    sourcePath: decision.sourcePath,
  };
}

function build(releases, decisions, specsCommit, options = {}) {
  const { taxonomy = null, discovery = null, websiteCommit = "unknown" } = options;
  const orderedReleases = [...releases.values()].sort((left, right) => {
    const idOrder = compareOrdinal(left.identity.id, right.identity.id);
    if (idOrder !== 0) return idOrder;
    return -compareVersions(left.identity.version, right.identity.version);
  });
  const releaseNodes = orderedReleases.map((release) =>
    buildReleaseNode(release, decisions, taxonomy),
  );
  const orderedDecisions = [...decisions.values()].sort((left, right) =>
    compareOrdinal(left.id, right.id),
  );
  const catalogNodes = orderedDecisions.map((decision) =>
    buildCatalogNode(decision, releases),
  );
  const snapshotId = createHash("sha256")
    .update(`${EXPORT_CONTRACT_REVISION}\0${specsCommit}\0${websiteCommit}`)
    .digest("hex");
  const base = {
    schemaVersion: SCHEMA_VERSION,
    snapshot: snapshotId,
    apiVersion: "v1",
    discoverySchema: DISCOVERY_SCHEMA,
    specsRepository: "algspec/specs",
    websiteRepository: "algspec/website",
    specsCommit,
    websiteCommit,
    validatorVersion: "1.2.0",
    format: {
      edition: "1.4",
      url: "https://algspec.org/formats/1.4/",
    },
    capabilityRegistryVersion: taxonomy?.capabilitiesVersion ?? null,
    termsVersion: taxonomy?.termsVersion ?? null,
    releases: releaseNodes,
    catalog: catalogNodes,
  };
  if (discovery !== null) {
    return {
      ...base,
      taxonomy: {
        termsVersion: taxonomy?.termsVersion ?? null,
        capabilitiesVersion: taxonomy?.capabilitiesVersion ?? null,
        terms: discovery.terms,
        capabilities: discovery.capabilities,
      },
      tasks: discovery.tasks,
      taskSynonyms: discovery.taskSynonyms,
      relationships: discovery.relationships,
      suggestions: discovery.suggestions,
      overlays: discovery.overlays,
      reports: discovery.reports,
    };
  }
  return base;
}

function write(directory, snapshot) {
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    join(directory, "snapshot.json"),
    `${JSON.stringify(snapshot, null, 2)}\n`,
  );
}

export const SnapshotExporter = { SchemaVersion: SCHEMA_VERSION, build, write };
