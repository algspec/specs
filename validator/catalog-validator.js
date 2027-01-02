// Validates editorial catalog records and resolves recommendations, previews and effective notices.
// Not responsible for validating release TOML or protecting published bytes.
// Called after all release files have been parsed and before a snapshot is exported.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, relative } from "node:path";
import { TextDecoder } from "node:util";
import { loadOverlays, validateOverlayCycles } from "./discovery.js";
import { loadTaxonomy, validateReleaseCapabilities } from "./taxonomy.js";
import { addUnique, isDate, isId, isText, isVersion } from "./toml-rules.js";

function isJsonObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validate(collectionRoot, releases, findings, forPublication, taxonomy = null, overlays = null) {
  const decisions = new Map();
  const resolvedTaxonomy = taxonomy ?? loadTaxonomy(collectionRoot, findings);
  const catalogDir = join(collectionRoot, "catalog");
  if (!existsSync(catalogDir) || !statSync(catalogDir).isDirectory()) {
    for (const id of distinctReleaseIds(releases)) {
      reportMissing(id, findings, forPublication);
    }
    validateRelationTargets(releases, findings);
    validateSupersessionCycles(releases, decisions, findings);
    validateReplacementTargets(releases, decisions, findings);
    validateReleaseCapabilities(resolvedTaxonomy, releases, findings, forPublication);
    if (overlays !== null) validateOverlayCycles(releases, decisions, overlays, findings);
    return decisions;
  }

  const fileNames = readdirSync(catalogDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort();
  for (const fileName of fileNames) {
    const filePath = join(catalogDir, fileName);
    const relativePath = relative(collectionRoot, filePath).replaceAll("\\", "/");
    let root;
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(filePath));
      root = JSON.parse(text);
    } catch (error) {
      findings.error(
        "catalog-json",
        relativePath,
        "",
        error instanceof Error ? error.message : String(error),
      );
      continue;
    }
    const decision = parseRecord(
      root,
      basename(fileName, extname(fileName)),
      relativePath,
      releases,
      findings,
      forPublication,
    );
    if (decision === null) continue;
    if (decisions.has(decision.id)) {
      findings.error(
        "duplicate-catalog",
        relativePath,
        "id",
        `Duplicate catalog record for '${decision.id}'.`,
      );
    } else {
      decisions.set(decision.id, decision);
    }
  }

  for (const id of distinctReleaseIds(releases)) {
    if (!decisions.has(id)) reportMissing(id, findings, forPublication);
  }
  validateRelationTargets(releases, findings);
  validateSupersessionCycles(releases, decisions, findings);
  validateReplacementTargets(releases, decisions, findings);
  validateReleaseCapabilities(resolvedTaxonomy, releases, findings, forPublication);
  if (overlays === null) {
    const loaded = loadOverlays(collectionRoot, releases, resolvedTaxonomy, findings);
    validateOverlayCycles(releases, decisions, loaded, findings);
  } else {
    validateOverlayCycles(releases, decisions, overlays, findings);
  }
  return decisions;
}

function distinctReleaseIds(releases) {
  const seen = new Set();
  const ids = [];
  for (const release of releases.values()) {
    if (!seen.has(release.identity.id)) {
      seen.add(release.identity.id);
      ids.push(release.identity.id);
    }
  }
  return ids;
}

function reportMissing(id, findings, forPublication) {
  if (forPublication) {
    findings.publication(
      "missing-catalog-record",
      "catalog",
      id,
      `Catalog record for '${id}' is required for publication.`,
    );
  } else {
    findings.warning(
      "missing-catalog-record",
      "catalog",
      id,
      `No catalog record for '${id}'; no recommendation can be resolved.`,
    );
  }
}

function parseRecord(root, fileName, relativePath, releases, findings, forPublication) {
  if (!isJsonObject(root)) {
    findings.error(
      "catalog-shape",
      relativePath,
      "",
      "Catalog record must be a JSON object.",
    );
    return null;
  }
  const allowed = new Set(["id", "recommended_version", "preview_version", "notices"]);
  for (const key of Object.keys(root)) {
    if (!allowed.has(key)) {
      findings.error(
        "catalog-unknown-key",
        relativePath,
        key,
        `Unknown catalog key '${key}'.`,
      );
    }
  }
  if (!Object.hasOwn(root, "id") || typeof root.id !== "string") {
    findings.error("catalog-id", relativePath, "id", "Catalog record requires a string id.");
    return null;
  }
  const id = root.id;
  if (!isId(id)) {
    findings.error("catalog-id", relativePath, "id", "Catalog id is not a valid AlgSpec ID.", {
      actual: id,
    });
  }
  if (fileName !== id) {
    findings.error(
      "catalog-filename",
      relativePath,
      "id",
      "Catalog filename must equal the ID.",
      { expected: id, actual: fileName },
    );
  }
  const available = new Map();
  for (const release of releases.values()) {
    if (release.identity.id === id) available.set(release.identity.version, release);
  }

  const recommended = readOptionalVersion(root, "recommended_version", relativePath, findings);
  const preview = readOptionalVersion(root, "preview_version", relativePath, findings);
  const notices = readNotices(root, relativePath, available, findings);
  for (const key of ["recommended_version", "preview_version", "notices"]) {
    if (!Object.hasOwn(root, key)) {
      findings.error(
        "catalog-missing-field",
        relativePath,
        key,
        `Catalog record requires '${key}'.`,
      );
    }
  }
  if (recommended !== null) {
    if (!available.has(recommended)) {
      findings.error(
        "catalog-missing-release",
        relativePath,
        "recommended_version",
        `Recommended version '${recommended}' does not exist for '${id}'.`,
      );
    } else {
      const release = available.get(recommended);
      const withdrawn = notices.some(
        (notice) => notice.version === recommended && notice.severity === "withdrawn",
      );
      if (withdrawn) {
        findings.publication(
          "ineligible-recommendation",
          relativePath,
          "recommended_version",
          "A release with a withdrawal notice cannot be recommended.",
        );
      }
      const usesPublishedStatus =
        release.identity.format === "1.3" || release.identity.format === "1.4";
      const eligible = usesPublishedStatus
        ? release.identity.status === "published"
        : release.identity.status === "reviewed" ||
          release.identity.status === "reproduced";
      if (!eligible) {
        findings.publication(
          "ineligible-recommendation",
          relativePath,
          "recommended_version",
          usesPublishedStatus
            ? "Only published format 1.3 or 1.4 releases are eligible for recommendation."
            : "Only reviewed or reproduced releases are eligible for recommendation.",
          release.identity.status,
        );
      }
    }
  }
  if (preview !== null) {
    if (!available.has(preview)) {
      findings.error(
        "catalog-missing-release",
        relativePath,
        "preview_version",
        `Preview version '${preview}' does not exist for '${id}'.`,
      );
    } else if (
      notices.some(
        (notice) => notice.version === preview && notice.severity === "withdrawn",
      )
    ) {
      findings.publication(
        "ineligible-preview",
        relativePath,
        "preview_version",
        "A withdrawn release cannot be displayed as a draft preview.",
      );
    }
  }
  return {
    id,
    recommendedVersion: recommended,
    previewVersion: preview,
    notices,
    sourcePath: relativePath,
  };
}

function readOptionalVersion(root, key, relativePath, findings) {
  if (!Object.hasOwn(root, key) || root[key] === null) return null;
  const raw = root[key];
  if (typeof raw !== "string") {
    findings.error(
      "catalog-type",
      relativePath,
      key,
      `'${key}' must be a version string or null.`,
    );
    return null;
  }
  if (!isVersion(raw)) {
    findings.error(
      "catalog-version",
      relativePath,
      key,
      `'${key}' must be a valid version.`,
      { actual: raw },
    );
    return null;
  }
  return raw;
}

function readNotices(root, relativePath, available, findings) {
  const result = [];
  if (!Object.hasOwn(root, "notices")) return result;
  const raw = root.notices;
  if (!Array.isArray(raw)) {
    findings.error("catalog-type", relativePath, "notices", "notices must be an array.");
    return result;
  }
  let index = 0;
  for (const item of raw) {
    const path = `notices/${index}`;
    if (!isJsonObject(item)) {
      findings.error(
        "catalog-type",
        relativePath,
        path,
        "Each notice must be an object.",
      );
    } else {
      readNotice(item, path, relativePath, available, findings, result);
    }
    index += 1;
  }
  return result;
}

function readNotice(item, path, relativePath, available, findings, result) {
  const allowed = new Set(["version", "severity", "date", "reason", "replacement"]);
  for (const key of Object.keys(item)) {
    if (!allowed.has(key)) {
      findings.error(
        "catalog-unknown-key",
        relativePath,
        `${path}/${key}`,
        `Unknown notice key '${key}'.`,
      );
    }
  }
  const version = stringProperty(item, "version", path, relativePath, findings);
  const severity = stringProperty(item, "severity", path, relativePath, findings);
  const date = stringProperty(item, "date", path, relativePath, findings);
  const reason = stringProperty(item, "reason", path, relativePath, findings);
  if (version !== null && !available.has(version)) {
    findings.error(
      "catalog-missing-release",
      relativePath,
      `${path}/version`,
      `Notice target version '${version}' does not exist.`,
    );
  }
  if (severity !== null && severity !== "advisory" && severity !== "withdrawn") {
    findings.error(
      "catalog-severity",
      relativePath,
      `${path}/severity`,
      "Notice severity must be 'advisory' or 'withdrawn'.",
    );
  }
  if (date !== null && !isDate(date)) {
    findings.error(
      "catalog-date",
      relativePath,
      `${path}/date`,
      "Notice date must be a valid quoted Gregorian date.",
    );
  }
  if (reason !== null && !isText(reason)) {
    findings.error(
      "catalog-reason",
      relativePath,
      `${path}/reason`,
      "Notice reason must be nonempty text.",
    );
  }
  let replacementId = null;
  let replacementVersion = null;
  if (Object.hasOwn(item, "replacement") && item.replacement !== null) {
    const replacement = item.replacement;
    if (!isJsonObject(replacement)) {
      findings.error(
        "catalog-type",
        relativePath,
        `${path}/replacement`,
        "replacement must be an object.",
      );
    } else {
      for (const key of Object.keys(replacement)) {
        if (key !== "id" && key !== "version") {
          findings.error(
            "catalog-unknown-key",
            relativePath,
            `${path}/replacement/${key}`,
            `Unknown replacement key '${key}'.`,
          );
        }
      }
      replacementId = stringProperty(
        replacement,
        "id",
        `${path}/replacement`,
        relativePath,
        findings,
        true,
      );
      replacementVersion = stringProperty(
        replacement,
        "version",
        `${path}/replacement`,
        relativePath,
        findings,
        true,
      );
      if (replacementId !== null && !isId(replacementId)) {
        findings.error(
          "catalog-id",
          relativePath,
          `${path}/replacement/id`,
          "Replacement id is invalid.",
        );
      }
      if (replacementVersion !== null && !isVersion(replacementVersion)) {
        findings.error(
          "catalog-version",
          relativePath,
          `${path}/replacement/version`,
          "Replacement version is invalid.",
        );
      }
      if (replacementVersion !== null && replacementId === null) {
        findings.error(
          "catalog-replacement",
          relativePath,
          `${path}/replacement/version`,
          "A replacement version requires a replacement id.",
        );
      }
    }
  }
  if (version !== null && severity !== null && date !== null && reason !== null) {
    result.push({
      version,
      severity,
      date,
      reason,
      replacementId,
      replacementVersion,
    });
  }
}

function stringProperty(item, key, path, relativePath, findings, optional = false) {
  if (!Object.hasOwn(item, key)) {
    if (!optional) {
      findings.error(
        "catalog-missing-field",
        relativePath,
        `${path}/${key}`,
        `Notice requires '${key}'.`,
      );
    }
    return null;
  }
  const raw = item[key];
  if (typeof raw !== "string") {
    findings.error(
      "catalog-type",
      relativePath,
      `${path}/${key}`,
      `'${key}' must be a string.`,
    );
    return null;
  }
  return raw;
}

function effectiveStatus(release, decisions) {
  const decision = decisions.get(release.identity.id);
  if (
    decision !== undefined &&
    decision.notices.some(
      (notice) =>
        notice.version === release.identity.version && notice.severity === "withdrawn",
    )
  ) {
    return "withdrawn";
  }
  return release.identity.status;
}

function noticesFor(release, decisions) {
  const decision = decisions.get(release.identity.id);
  if (decision === undefined) return [];
  return decision.notices.filter((notice) => notice.version === release.identity.version);
}

function validateReplacementTargets(releases, decisions, findings) {
  for (const decision of decisions.values()) {
    for (const notice of decision.notices) {
      if (notice.replacementId === null) continue;
      const exists =
        notice.replacementVersion === null
          ? [...releases.values()].some(
              (release) => release.identity.id === notice.replacementId,
            )
          : releases.has(`${notice.replacementId}@${notice.replacementVersion}`);
      if (!exists) {
        const target =
          notice.replacementVersion === null
            ? notice.replacementId
            : `${notice.replacementId}@${notice.replacementVersion}`;
        findings.error(
          "catalog-replacement-missing",
          decision.sourcePath,
          "notices/replacement",
          `Replacement target '${target}' does not exist.`,
        );
      }
    }
  }
}

function validateRelationTargets(releases, findings) {
  const ids = new Set([...releases.values()].map((release) => release.identity.id));
  const versions = new Set(
    [...releases.values()].map(
      (release) => `${release.identity.id}@${release.identity.version}`,
    ),
  );
  for (const release of releases.values()) {
    const relations = release.raw.relations;
    if (!Array.isArray(relations)) continue;
    let index = 0;
    for (const relation of relations) {
      if (
        isJsonObject(relation) &&
        Object.hasOwn(relation, "entry") &&
        typeof relation.entry === "string"
      ) {
        const entry = relation.entry;
        if (entry === release.identity.id) {
          findings.publication(
            "self-relation",
            release.sourcePath,
            `relations/${index}/entry`,
            "A catalog relation must target another method, not the source entry.",
          );
        }
        if (!ids.has(entry)) {
          findings.publication(
            "unresolved-relation-entry",
            release.sourcePath,
            `relations/${index}/entry`,
            `Catalog relation target '${entry}' does not exist.`,
          );
        } else if (
          Object.hasOwn(relation, "version") &&
          typeof relation.version === "string" &&
          !versions.has(`${entry}@${relation.version}`)
        ) {
          findings.publication(
            "unresolved-relation-version",
            release.sourcePath,
            `relations/${index}/version`,
            `Catalog relation release '${entry}@${relation.version}' does not exist.`,
          );
        }
      }
      index += 1;
    }
  }
}

function compareVersionNumbers(left, right) {
  const a = String(left).split(".").map((part) => BigInt(part));
  const b = String(right).split(".").map((part) => BigInt(part));
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const av = a[index] ?? 0n;
    const bv = b[index] ?? 0n;
    if (av !== bv) return av < bv ? -1 : 1;
  }
  return 0;
}

function validateSupersessionCycles(releases, decisions, findings) {
  const byId = new Map();
  for (const release of releases.values()) {
    const id = release.identity.id;
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(release);
  }
  const current = new Map();
  for (const [id, list] of byId) {
    const decision = decisions.get(id);
    const preferred = decision?.recommendedVersion ?? decision?.previewVersion ?? null;
    const chosen =
      (preferred === null
        ? null
        : list.find((release) => release.identity.version === preferred)) ??
      [...list].sort((left, right) =>
        compareVersionNumbers(right.identity.version, left.identity.version),
      )[0];
    if (chosen) current.set(id, chosen);
  }
  const buildEdges = (selection) => {
    const edges = new Map();
    const addEdge = (older, newer) => {
      if (!edges.has(older)) edges.set(older, new Set());
      edges.get(older).add(newer);
      if (!edges.has(newer)) edges.set(newer, new Set());
    };
    for (const id of selection.keys()) if (!edges.has(id)) edges.set(id, new Set());
    for (const [id, release] of selection) {
      const relations = release.raw.relations;
      if (!Array.isArray(relations)) continue;
      for (const relation of relations) {
        if (!isJsonObject(relation) || typeof relation.entry !== "string") continue;
        if (relation.kind === "superseded-by") addEdge(id, relation.entry);
        else if (relation.kind === "supersedes") addEdge(relation.entry, id);
      }
    }
    return edges;
  };
  const check = (selection, file) => {
    const edges = buildEdges(selection);
    const visiting = new Set();
    const visited = new Set();
    for (const id of edges.keys()) {
      if (hasCycle(id, edges, visiting, visited)) {
        findings.publication(
          "supersession-cycle",
          file,
          id,
          "Supersession relations form a cycle.",
        );
        return false;
      }
      visiting.clear();
      visited.clear();
    }
    return true;
  };
  if (!check(current, "catalog")) return;
  // Check each staged candidate substituted for its method's current selection.
  for (const [id, list] of byId) {
    for (const candidate of list) {
      if (current.get(id) === candidate) continue;
      const proposal = new Map(current);
      proposal.set(id, candidate);
      if (!check(proposal, candidate.sourcePath)) return;
    }
  }
}

function hasCycle(id, edges, visiting, visited) {
  if (visiting.has(id)) return true;
  if (!addUnique(visited, id)) return false;
  visiting.add(id);
  if (edges.has(id)) {
    for (const target of edges.get(id)) {
      if (hasCycle(target, edges, visiting, visited)) return true;
    }
  }
  visiting.delete(id);
  return false;
}

export const CatalogValidator = { validate, effectiveStatus, noticesFor };
