// Loads editorial relationship overlays and derives the resolved discovery model and reports.
// Not responsible for parsing TOML, selecting recommendations or rendering website pages.
// Used by catalog validation and snapshot export.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { TextDecoder } from "node:util";
import { compareOrdinal } from "./ordering.js";
import { humanize, resolveReleaseTasks, TERM_DIMENSIONS } from "./taxonomy.js";
import { isId, isText, isVersion, relationKinds12 } from "./toml-rules.js";

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonemptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function normalize(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function compareVersions(left, right) {
  const a = String(left).split(".").map((part) => BigInt(part));
  const b = String(right).split(".").map((part) => BigInt(part));
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const av = a[index] ?? 0n;
    const bv = b[index] ?? 0n;
    if (av !== bv) return av < bv ? -1 : 1;
  }
  return 0;
}

function relationEdgesForRelease(release) {
  const relations = Array.isArray(release.raw?.relations) ? release.raw.relations : [];
  return relations.filter(
    (relation) =>
      isObject(relation) &&
      typeof relation.entry === "string" &&
      isId(relation.entry) &&
      typeof relation.kind === "string",
  );
}

export function loadOverlays(collectionRoot, releases, taxonomy, findings) {
  const overlaysDir = join(collectionRoot, "catalog", "overlays");
  const result = [];
  if (!existsSync(overlaysDir) || !statSync(overlaysDir).isDirectory()) return result;
  const seen = new Set();
  const files = readdirSync(overlaysDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
    .map((entry) => entry.name)
    .sort(compareOrdinal);
  for (const fileName of files) {
    const filePath = join(overlaysDir, fileName);
    const relativePath = relative(collectionRoot, filePath).replaceAll("\\", "/");
    let root;
    try {
      root = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(filePath)));
    } catch (error) {
      findings.error(
        "overlay-json",
        relativePath,
        "",
        error instanceof Error ? error.message : String(error),
      );
      continue;
    }
    const items = Array.isArray(root) ? root : isObject(root) && Array.isArray(root.overlays) ? root.overlays : null;
    if (items === null) {
      findings.error(
        "overlay-shape",
        relativePath,
        "",
        "Overlay file must be an array or an object with an overlays array.",
      );
      continue;
    }
    let index = 0;
    for (const item of items) {
      const path = `overlays/${index}`;
      index += 1;
      if (!isObject(item)) {
        findings.error("overlay-entry", relativePath, path, "Overlay entry must be an object.");
        continue;
      }
      const allowed = new Set([
        "source",
        "source_version",
        "kind",
        "target",
        "entry",
        "version",
        "reason",
        "conditions",
        "sources",
      ]);
      for (const key of Object.keys(item)) {
        if (!allowed.has(key)) {
          findings.error(
            "overlay-unknown-key",
            relativePath,
            `${path}/${key}`,
            `Unknown overlay key '${key}'.`,
          );
        }
      }
      const source = item.source;
      const sourceVersion = item.source_version;
      const kind = item.kind;
      const target = item.target;
      const entry = item.entry;
      if (typeof source !== "string" || !isId(source)) {
        findings.error("overlay-source", relativePath, `${path}/source`, "Overlay source must be a valid ID.");
        continue;
      }
      if (typeof sourceVersion !== "string" || !isVersion(sourceVersion)) {
        findings.error(
          "overlay-source-version",
          relativePath,
          `${path}/source_version`,
          "Overlay source_version must be a valid version.",
        );
        continue;
      }
      if (typeof kind !== "string" || !relationKinds12.includes(kind)) {
        findings.error(
          "overlay-kind",
          relativePath,
          `${path}/kind`,
          "Overlay kind must be one of the 1.2 relationship kinds.",
        );
        continue;
      }
      if (typeof target !== "string" || !isNonemptyString(target)) {
        findings.error(
          "overlay-target",
          relativePath,
          `${path}/target`,
          "Overlay target must name the exact original target.",
        );
        continue;
      }
      if (typeof entry !== "string" || !isId(entry, 64)) {
        findings.error(
          "overlay-entry",
          relativePath,
          `${path}/entry`,
          "Overlay entry must be a verified target ID.",
        );
        continue;
      }
      if (typeof item.reason !== "string" || !isText(item.reason)) {
        findings.error(
          "overlay-reason",
          relativePath,
          `${path}/reason`,
          "Overlay requires a nonempty reason.",
        );
        continue;
      }
      if (Object.hasOwn(item, "conditions") && !isText(item.conditions)) {
        findings.error(
          "overlay-conditions",
          relativePath,
          `${path}/conditions`,
          "Overlay conditions must be nonempty text.",
        );
        continue;
      }
      if (
        (kind === "superseded-by" || kind === "supersedes") &&
        !Object.hasOwn(item, "conditions")
      ) {
        findings.error(
          "overlay-conditions",
          relativePath,
          `${path}/conditions`,
          `An editorial ${kind} link requires conditions.`,
        );
        continue;
      }
      const sourceKey = `${source}@${sourceVersion}`;
      const sourceRelease = releases.get(sourceKey);
      if (sourceRelease === undefined) {
        findings.publication(
          "overlay-missing-source",
          relativePath,
          `${path}/source`,
          `Overlay source release '${sourceKey}' does not exist.`,
        );
        continue;
      }
      const ids = new Set([...releases.values()].map((release) => release.identity.id));
      if (!ids.has(entry)) {
        findings.publication(
          "overlay-missing-target",
          relativePath,
          `${path}/entry`,
          `Overlay target '${entry}' does not exist.`,
        );
        continue;
      }
      if (entry === source) {
        findings.publication(
          "overlay-self-link",
          relativePath,
          `${path}/entry`,
          "An overlay cannot link a method to itself.",
        );
        continue;
      }
      let version = null;
      if (Object.hasOwn(item, "version")) {
        if (typeof item.version !== "string" || !isVersion(item.version)) {
          findings.error(
            "overlay-version",
            relativePath,
            `${path}/version`,
            "Overlay version must be a valid target release version.",
          );
          continue;
        }
        if (!releases.has(`${entry}@${item.version}`)) {
          findings.publication(
            "overlay-missing-target-release",
            relativePath,
            `${path}/version`,
            `Overlay target release '${entry}@${item.version}' does not exist.`,
          );
          continue;
        }
        version = item.version;
      }
      let sources = [];
      if (Object.hasOwn(item, "sources")) {
        if (
          !Array.isArray(item.sources) ||
          item.sources.length === 0 ||
          !item.sources.every((value) => typeof value === "string" && isId(value))
        ) {
          findings.error(
            "overlay-sources",
            relativePath,
            `${path}/sources`,
            "Overlay sources must be a nonempty array of source IDs.",
          );
          continue;
        }
        sources = [...item.sources];
      }
      if (kind === "compared-with" && sources.length === 0) {
        findings.error(
          "overlay-compared-with",
          relativePath,
          `${path}/sources`,
          "A compared-with overlay requires comparison sources.",
        );
        continue;
      }
      const localSources = new Map(
        (Array.isArray(sourceRelease.raw.sources) ? sourceRelease.raw.sources : [])
          .filter((source) => isObject(source) && typeof source.id === "string")
          .map((source) => [source.id, source]),
      );
      let citationValid = true;
      for (const sourceId of sources) {
        if (!localSources.has(sourceId)) {
          findings.publication(
            "overlay-source-reference",
            relativePath,
            `${path}/sources`,
            `Overlay source '${sourceId}' is not declared in ${sourceKey}.`,
          );
          citationValid = false;
        }
      }
      if (!citationValid) continue;
      const duplicateKey = `${source}\u0000${sourceVersion}\u0000${kind}\u0000${entry}\u0000${version ?? ""}`;
      const duplicateTargetKey = `${source}\u0000${sourceVersion}\u0000${kind}\u0000${target}`;
      if (seen.has(duplicateKey) || seen.has(duplicateTargetKey)) {
        findings.error(
          "overlay-duplicate",
          relativePath,
          path,
          "Duplicate editorial overlay link.",
        );
        continue;
      }
      seen.add(duplicateKey);
      seen.add(duplicateTargetKey);
      // Retire an overlay once the immutable release contains an equivalent authored link.
      const supersededByAuthor = relationEdgesForRelease(sourceRelease).some(
        (relation) =>
          relation.kind === kind &&
          (relation.entry === entry ||
            (typeof relation.entry !== "string" && normalize(relation.target) === normalize(target))),
      );
      if (supersededByAuthor) continue;
      result.push({
        from: source,
        from_version: sourceVersion,
        to: entry,
        ...(version ? { to_version: version } : {}),
        kind,
        target,
        reason: item.reason,
        ...(item.conditions ? { conditions: item.conditions } : {}),
        ...(sources.length > 0 ? { sources } : {}),
        origin: "editorial",
        sourcePath: relativePath,
      });
    }
  }
  void taxonomy;
  return result.sort(
    (left, right) =>
      compareOrdinal(left.from, right.from) ||
      compareOrdinal(left.from_version, right.from_version) ||
      compareOrdinal(left.kind, right.kind) ||
      compareOrdinal(left.to, right.to) ||
      compareOrdinal(left.to_version ?? "", right.to_version ?? ""),
  );
}

function findSupersessionEdges(releases, decisions, overlays) {
  const byId = new Map();
  for (const release of releases.values()) {
    if (!byId.has(release.identity.id)) byId.set(release.identity.id, []);
    byId.get(release.identity.id).push(release);
  }
  const chosen = new Map();
  for (const [id, list] of byId) {
    const decision = decisions.get(id);
    const preferred = decision?.recommendedVersion ?? decision?.previewVersion ?? null;
    const selected =
      (preferred === null
        ? null
        : list.find((release) => release.identity.version === preferred)) ??
      [...list].sort((left, right) =>
        compareVersions(right.identity.version, left.identity.version),
      )[0];
    if (selected) chosen.set(id, selected);
  }
  const edges = new Map();
  const add = (older, newer) => {
    if (!edges.has(older)) edges.set(older, new Set());
    edges.get(older).add(newer);
    if (!edges.has(newer)) edges.set(newer, new Set());
  };
  for (const release of chosen.values()) {
    const id = release.identity.id;
    for (const relation of release.raw.relations ?? []) {
      if (!isObject(relation) || typeof relation.entry !== "string") continue;
      if (relation.kind === "superseded-by") add(id, relation.entry);
      else if (relation.kind === "supersedes") add(relation.entry, id);
    }
  }
  for (const overlay of overlays) {
    if (overlay.kind === "superseded-by") add(overlay.from, overlay.to);
    else if (overlay.kind === "supersedes") add(overlay.to, overlay.from);
  }
  return edges;
}

function hasCycle(start, edges, visiting = new Set(), visited = new Set()) {
  if (visiting.has(start)) return true;
  if (visited.has(start)) return false;
  visiting.add(start);
  for (const next of edges.get(start) ?? []) {
    if (hasCycle(next, edges, visiting, visited)) return true;
  }
  visiting.delete(start);
  visited.add(start);
  return false;
}

export function validateOverlayCycles(releases, decisions, overlays, findings) {
  if (overlays.length === 0) return;
  const edges = findSupersessionEdges(releases, decisions, overlays);
  for (const id of edges.keys()) {
    if (hasCycle(id, edges)) {
      findings.publication(
        "supersession-cycle",
        "catalog/overlays",
        id,
        "Supersession relations, including editorial links, form a cycle.",
      );
      return;
    }
  }
}

function selectedForGraph(release, decisions) {
  const decision = decisions.get(release.identity.id);
  return decision?.recommendedVersion === release.identity.version;
}

function resolveTermsForTaxonomy(taxonomy, releases) {
  const terms = [];
  const seen = new Set();
  for (const term of taxonomy.registeredTerms) {
    const key = `${term.dimension}\u0000${term.id}`;
    seen.add(key);
    terms.push({
      dimension: term.dimension,
      key: term.id,
      label: term.label,
      definition: term.definition,
      synonyms: [...term.synonyms],
      phrases: [...term.phrases],
      ...(term.question ? { question: term.question } : {}),
      ...(term.output ? { output: term.output } : {}),
      ...(term.example ? { example: term.example } : {}),
    });
  }
  for (const release of releases.values()) {
    const classification = release.raw.classification;
    if (!isObject(classification)) continue;
    const fields = [
      ["task", "tasks"],
      ["domain", "domains"],
      ["technique", "techniques"],
      ["input", "inputs"],
      ["tag", "tags"],
    ];
    for (const [dimension, field] of fields) {
      if (!Array.isArray(classification[field])) continue;
      for (const raw of classification[field]) {
        if (typeof raw !== "string") continue;
        const preferred = taxonomy.resolveTerm(dimension, raw);
        const canonical = taxonomy.terms.get(dimension)?.has(preferred) ?? false;
        if (canonical) continue;
        const key = `${dimension}\u0000${raw}`;
        if (seen.has(key)) continue;
        seen.add(key);
        terms.push({
          dimension,
          key: raw,
          label: raw,
          definition: "Pending editorial definition for this provisional term.",
          synonyms: [],
          phrases: [],
          provisional: true,
        });
      }
    }
  }
  terms.sort(
    (left, right) =>
      compareOrdinal(left.dimension, right.dimension) || compareOrdinal(left.key, right.key),
  );
  return terms;
}

function strongestSharedFeature(shared) {
  if (shared.tasks.length > 0)
    return {
      reason: `Also solves ${shared.tasks.slice(0, 2).join(", ")}`,
      kind: "shared-task",
    };
  if (shared.techniques.length > 0)
    return {
      reason: `Shares technique ${shared.techniques[0]}`,
      kind: "shared-technique",
    };
  return {
    reason: `Shares application phrase “${shared.applications[0]}”`,
    kind: "shared-application",
  };
}

export function buildDiscoveryModel(releases, decisions, taxonomy, overlays) {
  const releasesById = new Map();
  for (const release of releases.values()) {
    if (!releasesById.has(release.identity.id)) releasesById.set(release.identity.id, []);
    releasesById.get(release.identity.id).push(release);
  }
  const recommended = new Map();
  for (const [id, list] of releasesById) {
    const decision = decisions.get(id);
    if (decision?.recommendedVersion === null || decision === undefined) continue;
    const release = list.find((item) => item.identity.version === decision.recommendedVersion);
    if (release) recommended.set(id, release);
  }
  const terms = resolveTermsForTaxonomy(taxonomy, releases);

  const capabilities = [...taxonomy.capabilities.values()]
    .sort((left, right) => compareOrdinal(left.key, right.key))
    .map((record) => ({
      dimension: "capability",
      key: record.key,
      label: record.label,
      definition: record.definition,
      synonyms: [...record.synonyms],
      phrases: [...record.phrases],
      tasks: [...record.tasks],
    }));

  // Task membership uses recommended releases after synonym resolution.
  const taskRecords = new Map();
  for (const term of terms) {
    if (term.dimension !== "task") continue;
    taskRecords.set(term.key, {
      id: term.key,
      label: term.label,
      definition: term.definition,
      provisional: term.provisional === true,
      synonyms: [...term.synonyms],
      phrases: [...term.phrases],
      ...(term.question ? { question: term.question } : {}),
      ...(term.output ? { output: term.output } : {}),
      ...(term.example ? { example: term.example } : {}),
      capabilities: [...(taxonomy.capabilityTasks.get(term.key) ?? [])],
      entries: [],
    });
  }
  for (const [id, release] of recommended) {
    for (const task of resolveReleaseTasks(taxonomy, release)) {
      if (!taskRecords.has(task)) {
        taskRecords.set(task, {
          id: task,
          label: task,
          definition: "Pending editorial definition for this provisional task.",
          provisional: true,
          synonyms: [],
          phrases: [],
          capabilities: [...(taxonomy.capabilityTasks.get(task) ?? [])],
          entries: [],
        });
      }
      taskRecords.get(task).entries.push(id);
    }
  }
  const tasks = [...taskRecords.values()]
    .map((task) => ({
      ...task,
      entries: [...new Set(task.entries)].sort(compareOrdinal),
    }))
    .sort((left, right) => compareOrdinal(left.id, right.id));

  const taskSynonyms = {};
  for (const term of terms) {
    if (term.dimension !== "task" || term.provisional) continue;
    for (const synonym of term.synonyms) taskSynonyms[synonym] = term.key;
  }

  const relationships = [];
  for (const [id, release] of recommended) {
    for (const relation of relationEdgesForRelease(release)) {
      if (!releasesById.has(relation.entry)) continue;
      relationships.push({
        from: id,
        from_version: release.identity.version,
        to: relation.entry,
        ...(typeof relation.version === "string" ? { to_version: relation.version } : {}),
        kind: relation.kind,
        ...(typeof relation.target === "string" ? { target: relation.target } : {}),
        reason: String(relation.reason ?? ""),
        ...(typeof relation.conditions === "string" ? { conditions: relation.conditions } : {}),
        ...(Array.isArray(relation.sources) && relation.sources.length > 0
          ? { sources: [...relation.sources] }
          : {}),
        origin: "declared",
      });
    }
    for (const overlay of overlays) {
      if (overlay.from !== id || overlay.from_version !== release.identity.version) continue;
      relationships.push({
        from: overlay.from,
        from_version: overlay.from_version,
        to: overlay.to,
        ...(overlay.to_version ? { to_version: overlay.to_version } : {}),
        kind: overlay.kind,
        ...(overlay.target ? { target: overlay.target } : {}),
        reason: overlay.reason,
        ...(overlay.conditions ? { conditions: overlay.conditions } : {}),
        ...(overlay.sources ? { sources: overlay.sources } : {}),
        origin: "editorial",
      });
    }
  }
  relationships.sort(
    (left, right) =>
      compareOrdinal(left.from, right.from) ||
      compareOrdinal(left.kind, right.kind) ||
      compareOrdinal(left.to, right.to) ||
      compareOrdinal(left.to_version ?? "", right.to_version ?? "") ||
      compareOrdinal(left.origin, right.origin),
  );

  // Suggestions are limited to other recommended methods and kept out of the relationship export.
  const suggestions = {};
  const recommendedReleases = [...recommended.values()];
  for (const [id, release] of recommended) {
    const linked = new Set();
    for (const edge of relationships) {
      if (edge.from === id) linked.add(edge.to);
      if (edge.to === id) linked.add(edge.from);
    }
    const currentTasks = new Set(resolveReleaseTasks(taxonomy, release));
    const currentTechniques = new Set(
      Array.isArray(release.raw.classification?.techniques)
        ? release.raw.classification.techniques.map((value) =>
            taxonomy.resolveTerm("technique", value),
          )
        : [],
    );
    const currentApplications = new Set(
      [
        ...(release.raw.discovery?.common_applications ?? []),
        ...(release.raw.assessment?.applications ?? []),
      ]
        .filter((value) => typeof value === "string")
        .map(normalize)
        .filter((value) => value.length > 0),
    );
    const candidates = [];
    for (const other of recommendedReleases) {
      if (other.identity.id === id || linked.has(other.identity.id)) continue;
      const otherTasks = new Set(resolveReleaseTasks(taxonomy, other));
      const otherTechniques = new Set(
        Array.isArray(other.raw.classification?.techniques)
          ? other.raw.classification.techniques.map((value) =>
              taxonomy.resolveTerm("technique", value),
            )
          : [],
      );
      const otherApplications = new Set(
        [
          ...(other.raw.discovery?.common_applications ?? []),
          ...(other.raw.assessment?.applications ?? []),
        ]
          .filter((value) => typeof value === "string")
          .map(normalize)
          .filter((value) => value.length > 0),
      );
      const shared = {
        tasks: [...currentTasks].filter((value) => otherTasks.has(value)).sort(compareOrdinal),
        techniques: [...currentTechniques]
          .filter((value) => otherTechniques.has(value))
          .sort(compareOrdinal),
        applications: [...currentApplications]
          .filter((value) => otherApplications.has(value))
          .sort(compareOrdinal),
      };
      if (
        shared.tasks.length === 0 &&
        shared.techniques.length === 0 &&
        shared.applications.length === 0
      )
        continue;
      const strongest = strongestSharedFeature(shared);
      candidates.push({
        id: other.identity.id,
        title: other.identity.title,
        page: `/specs/${other.identity.id}/`,
        reason: strongest.reason,
        kind: strongest.kind,
        sharedTasks: shared.tasks,
        sharedTechniques: shared.techniques,
        sharedApplications: shared.applications,
      });
    }
    candidates.sort(
      (left, right) =>
        right.sharedTasks.length - left.sharedTasks.length ||
        right.sharedTechniques.length - left.sharedTechniques.length ||
        right.sharedApplications.length - left.sharedApplications.length ||
        compareOrdinal(left.id, right.id),
    );
    suggestions[id] = candidates.slice(0, 3);
  }

  return {
    terms,
    tasks,
    taskSynonyms,
    capabilities,
    relationships,
    suggestions,
    overlays,
    resolveReleaseTasks: (release) => resolveReleaseTasks(taxonomy, release),
  };
}

export function buildDiscoveryReports(releases, decisions, taxonomy, model) {
  const titles = new Map();
  const aliases = new Map();
  for (const release of releases.values()) {
    const id = release.identity.id;
    if (!titles.has(id)) titles.set(id, new Set());
    titles.get(id).add(normalize(release.identity.title));
    const list = release.raw.classification?.aliases;
    if (Array.isArray(list)) {
      for (const alias of list) {
        if (typeof alias !== "string") continue;
        if (!aliases.has(normalize(alias))) aliases.set(normalize(alias), new Set());
        aliases.get(normalize(alias)).add(id);
      }
    }
  }
  const recommended = new Map();
  for (const release of releases.values()) {
    const decision = decisions.get(release.identity.id);
    if (decision?.recommendedVersion === release.identity.version) {
      recommended.set(release.identity.id, release);
    }
  }
  const linkedIds = new Set();
  for (const edge of model.relationships) {
    linkedIds.add(edge.from);
    linkedIds.add(edge.to);
  }
  const methodsWithoutLinks = [...recommended.keys()]
    .filter((id) => !linkedIds.has(id))
    .sort(compareOrdinal);

  const unlinkedProseMatches = [];
  const unresolvedNames = [];
  const stalePins = [];
  const withdrawnTargets = [];
  for (const release of releases.values()) {
    const sourceId = release.identity.id;
    for (const relation of relationEdgesForRelease(release)) {
      if (typeof relation.version === "string") {
        const targetDecision = decisions.get(relation.entry);
        if (
          targetDecision?.recommendedVersion &&
          targetDecision.recommendedVersion !== relation.version
        ) {
          stalePins.push({
            source: sourceId,
            sourceVersion: release.identity.version,
            kind: relation.kind,
            target: relation.entry,
            pinnedVersion: relation.version,
            recommendedVersion: targetDecision.recommendedVersion,
          });
        }
        const targetRelease = releases.get(`${relation.entry}@${relation.version}`);
        const targetWithdrawn =
          targetRelease &&
          (targetRelease.identity.status === "withdrawn" ||
            (decisions
              .get(relation.entry)
              ?.notices.some(
                (notice) =>
                  notice.version === relation.version && notice.severity === "withdrawn",
              ) ??
              false));
        if (targetWithdrawn) {
          withdrawnTargets.push({
            source: sourceId,
            sourceVersion: release.identity.version,
            kind: relation.kind,
            target: relation.entry,
            targetVersion: relation.version,
          });
        }
      }
    }
    const rawRelations = Array.isArray(release.raw.relations) ? release.raw.relations : [];
    for (const relation of rawRelations) {
      if (
        !isObject(relation) ||
        typeof relation.target !== "string" ||
        typeof relation.entry === "string"
      )
        continue;
      const name = normalize(relation.target);
      const candidates = new Set();
      for (const [id, set] of titles) if (set.has(name)) candidates.add(id);
      for (const [alias, ids] of aliases) if (alias === name) for (const id of ids) candidates.add(id);
      if (candidates.has(sourceId)) candidates.delete(sourceId);
      if (candidates.size > 0) {
        unlinkedProseMatches.push({
          source: sourceId,
          sourceVersion: release.identity.version,
          kind: relation.kind,
          targetName: relation.target,
          candidateIds: [...candidates].sort(compareOrdinal),
          suggestion:
            "A matching catalog method exists. Queue a reviewed link-only PATCH if the target is confirmed.",
        });
      } else {
        unresolvedNames.push({
          source: sourceId,
          sourceVersion: release.identity.version,
          kind: relation.kind,
          targetName: relation.target,
        });
      }
    }
    const proseFields = [
      ...(Array.isArray(release.raw.assessment?.strengths)
        ? release.raw.assessment.strengths
        : []),
      ...(Array.isArray(release.raw.assessment?.drawbacks)
        ? release.raw.assessment.drawbacks
        : []),
      ...(typeof release.raw.assessment?.selection_advice === "string"
        ? [release.raw.assessment.selection_advice]
        : []),
    ];
    const linkedTargets = new Set(
      rawRelations
        .filter((relation) => isObject(relation) && typeof relation.entry === "string")
        .map((relation) => relation.entry),
    );
    for (const [otherId, set] of titles) {
      if (otherId === sourceId || linkedTargets.has(otherId)) continue;
      const title = [...set][0];
      if (!title || title.length < 8) continue;
      if (proseFields.some((text) => typeof text === "string" && normalize(text).includes(title))) {
        unlinkedProseMatches.push({
          source: sourceId,
          sourceVersion: release.identity.version,
          kind: "prose-mention",
          targetName: title,
          candidateIds: [otherId],
          suggestion: "Possible unlinked prose mention. Confirm the identity before creating a link.",
        });
      }
    }
  }

  const uncertainAliases = [];
  for (const [alias, ids] of aliases) {
    if (ids.size > 1) uncertainAliases.push({ term: alias, ids: [...ids].sort(compareOrdinal) });
  }
  const duplicateLabels = new Map();
  for (const term of model.terms) {
    const key = `${term.dimension}\u0000${normalize(term.label)}`;
    if (!duplicateLabels.has(key)) duplicateLabels.set(key, []);
    duplicateLabels.get(key).push(term.key);
  }
  const duplicateVocabularyProposals = [...duplicateLabels.entries()]
    .filter(([, keys]) => keys.length > 1)
    .map(([key, keys]) => {
      const [dimension, label] = key.split("\u0000");
      return { dimension, label, keys: keys.sort(compareOrdinal) };
    });

  const contradictions = [];
  for (const release of releases.values()) {
    const flags = release.raw.capabilities;
    if (!isObject(flags)) continue;
    for (const [affirmative, prerequisite] of [
      ["supports_atomic_batch_updates", "supports_batch_updates"],
      ["supports_negative_edge_weights", "supports_edge_weights"],
      ["guarantees_wait_freedom", "guarantees_lock_freedom"],
    ]) {
      if (flags[affirmative] === true && flags[prerequisite] === false) {
        contradictions.push({
          source: release.identity.id,
          sourceVersion: release.identity.version,
          affirmative,
          prerequisite,
        });
      }
    }
  }
  const missingExamples = model.tasks
    .filter((task) => !task.example)
    .map((task) => task.id)
    .sort(compareOrdinal);
  const historicalReleases = [...releases.values()]
    .filter(
      (release) =>
        release.identity.format !== "1.2" &&
        release.identity.format !== "1.3" &&
        release.identity.format !== "1.4",
    )
    .map((release) => ({
      id: release.identity.id,
      version: release.identity.version,
      format: release.identity.format,
    }))
    .sort(
      (left, right) =>
        compareOrdinal(left.id, right.id) || compareVersions(left.version, right.version),
    );
  return {
    methodsWithoutLinks,
    unlinkedProseMatches,
    unresolvedNames,
    stalePins,
    withdrawnTargets,
    uncertainAliases,
    contradictoryAdvice: contradictions,
    duplicateVocabularyProposals,
    missingExamples,
    historicalReleases,
  };
}

export function validateOverlayIds(releases, taxonomy) {
  void releases;
  void taxonomy;
  void TERM_DIMENSIONS;
  void humanize;
}
