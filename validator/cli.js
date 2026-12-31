// Command-line entry point for offline validation, inventory protection and snapshot export.
// Not responsible for schema rules, catalog semantics or website rendering.
// Invoked by contributors and by the website build preparation script.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { CatalogValidator } from "./catalog-validator.js";
import { Findings } from "./diagnostics.js";
import { Inventory } from "./inventory.js";
import { buildDiscoveryModel, buildDiscoveryReports, loadOverlays } from "./discovery.js";
import { compareOrdinal } from "./ordering.js";
import { SnapshotExporter } from "./snapshot-exporter.js";
import { SpecFileValidator } from "./spec-file-validator.js";
import { loadTaxonomy } from "./taxonomy.js";

const USAGE =
  "Usage: algspec-validator validate [collection] [--snapshot <dir>] [--inventory <file>] [--bootstrap-inventory <file>] [--specs-sha <sha>] [--website-sha <sha>] [--json]";

function parseOptions(args) {
  const result = {
    command: "validate",
    collection: ".",
    snapshotDirectory: null,
    inventoryPath: null,
    bootstrapInventoryPath: null,
    specsSha: null,
    websiteSha: null,
    json: false,
    showHelp: false,
  };
  if (args.length === 0) return null;
  if (args[0] === "help" || args[0] === "--help" || args[0] === "-h") {
    result.showHelp = true;
    return result;
  }
  let index = 0;
  if (args[0] === "validate" || args[0] === "snapshot") {
    result.command = args[0];
    index = 1;
  }
  const takeNext = () => {
    if (index + 1 >= args.length) return null;
    index += 1;
    return args[index];
  };
  for (; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--snapshot") {
      const value = takeNext();
      if (value === null) return null;
      result.snapshotDirectory = value;
    } else if (argument === "--inventory") {
      const value = takeNext();
      if (value === null) return null;
      result.inventoryPath = value;
    } else if (argument === "--bootstrap-inventory") {
      const value = takeNext();
      if (value === null) return null;
      result.bootstrapInventoryPath = value;
    } else if (argument === "--specs-sha") {
      const value = takeNext();
      if (value === null) return null;
      result.specsSha = value;
    } else if (argument === "--website-sha") {
      const value = takeNext();
      if (value === null) return null;
      result.websiteSha = value;
    } else if (argument === "--json") {
      result.json = true;
    } else if (argument === "--help" || argument === "-h") {
      result.showHelp = true;
    } else if (argument.startsWith("--") || result.collection !== ".") {
      return null;
    } else {
      result.collection = argument;
    }
  }
  if (result.bootstrapInventoryPath !== null && result.inventoryPath !== null) return null;
  if (result.command === "snapshot" && result.snapshotDirectory === null) return null;
  return result;
}

function isDirectory(path) {
  try {
    return existsSync(path) && statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function listTomlFiles(root) {
  if (!isDirectory(root)) return [];
  const files = [];
  const pending = [root];
  while (pending.length > 0) {
    const directory = pending.pop();
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) pending.push(fullPath);
      else if (entry.isFile() && entry.name.endsWith(".toml")) files.push(fullPath);
    }
  }
  return files.sort(compareOrdinal);
}

function quote(value) {
  return `'${value.replaceAll("'", "\\'")}'`;
}

function report(findings, json) {
  if (json) return;
  for (const finding of findings.ordered()) {
    const location =
      finding.line === null
        ? finding.file
        : `${finding.file}:${finding.line}:${finding.column ?? 1}`;
    const expected =
      finding.expected === null ? "" : ` expected=${quote(finding.expected)}`;
    const actual = finding.actual === null ? "" : ` actual=${quote(finding.actual)}`;
    console.error(
      `${location}: ${finding.severity} ${finding.code} ${finding.path}: ${finding.message}${expected}${actual}`,
    );
  }
}

function resolveGitCommit(collection) {
  try {
    const result = spawnSync("git", ["-C", collection, "rev-parse", "HEAD"], {
      encoding: "utf8",
      timeout: 5000,
    });
    if (result.status !== 0) return "unknown";
    const output = (result.stdout ?? "").trim();
    return output.length >= 7 ? output : "unknown";
  } catch {
    return "unknown";
  }
}

function run(args) {
  const options = parseOptions(args);
  if (options === null || options.showHelp) {
    console.error(USAGE);
    return options === null ? 2 : 0;
  }
  if (!isDirectory(options.collection)) {
    console.error(`Collection directory not found: ${options.collection}`);
    return 2;
  }

  const findings = new Findings();
  const releases = new Map();
  const entriesDir = join(options.collection, "entries");
  const files = listTomlFiles(entriesDir);
  if (files.length === 0) {
    findings.error("no-entries", "entries", "", "No release files were found under entries/.");
  }

  const publicationMode = options.snapshotDirectory !== null;
  for (const file of files) {
    const release = SpecFileValidator.validate(
      file,
      options.collection,
      findings,
      publicationMode,
    );
    if (release === null) continue;
    const key = `${release.identity.id}@${release.identity.version}`;
    if (!releases.has(key)) {
      releases.set(key, release);
    } else {
      findings.error(
        "duplicate-release",
        release.sourcePath,
        "spec/id",
        `Duplicate release pair '${key}'.`,
        { actual: releases.get(key).sourcePath },
      );
    }
  }

  const taxonomy = loadTaxonomy(options.collection, findings);
  const overlays = loadOverlays(options.collection, releases, taxonomy, findings);
  const decisions = CatalogValidator.validate(
    options.collection,
    releases,
    findings,
    publicationMode,
    taxonomy,
    overlays,
  );
  const specsCommit = options.specsSha ?? resolveGitCommit(options.collection);
  const model = buildDiscoveryModel(releases, decisions, taxonomy, overlays);
  const reports = buildDiscoveryReports(releases, decisions, taxonomy, model);

  for (const id of reports.methodsWithoutLinks) {
    findings.warning(
      "method-without-links",
      "catalog",
      id,
      `Recommended method '${id}' has no resolved incoming or outgoing relationship links.`,
    );
  }
  for (const item of reports.unlinkedProseMatches) {
    findings.warning(
      "unlinked-prose-match",
      "catalog",
      String(item.source),
      `Possible unlinked match for '${String(item.targetName)}' on '${String(item.source)}@${String(item.sourceVersion)}'.`,
    );
  }
  for (const item of reports.stalePins) {
    findings.warning(
      "stale-pin",
      "catalog",
      String(item.source),
      `Pinned relation from '${String(item.source)}@${String(item.sourceVersion)}' targets ${String(item.target)}@${String(item.pinnedVersion)} while ${String(item.recommendedVersion)} is recommended.`,
    );
  }
  for (const item of reports.withdrawnTargets) {
    findings.warning(
      "withdrawn-target",
      "catalog",
      String(item.source),
      `Relation from '${String(item.source)}@${String(item.sourceVersion)}' targets withdrawn release ${String(item.target)}@${String(item.targetVersion)}.`,
    );
  }
  for (const item of reports.uncertainAliases) {
    findings.warning(
      "ambiguous-alias",
      "catalog",
      String(item.term),
      `Alias '${String(item.term)}' matches more than one method: ${(item.ids ?? []).join(", ")}.`,
    );
  }
  for (const item of reports.contradictoryAdvice) {
    findings.warning(
      "contradictory-capability-claim",
      "catalog",
      String(item.source),
      `Capability '${String(item.affirmative)}' conflicts with '${String(item.prerequisite)} = false' on '${String(item.source)}@${String(item.sourceVersion)}'.`,
    );
  }
  for (const item of reports.duplicateVocabularyProposals) {
    findings.warning(
      "duplicate-vocabulary-label",
      "taxonomy/terms.json",
      String(item.dimension),
      `Duplicate ${String(item.dimension)} label '${String(item.label)}' across ${(item.keys ?? []).join(", ")}.`,
    );
  }

  const inventoryPath =
    options.inventoryPath ??
    (options.bootstrapInventoryPath === null && publicationMode
      ? join(options.collection, "inventory", "published-inventory.json")
      : null);
  if (options.bootstrapInventoryPath === null && inventoryPath !== null) {
    const trusted = Inventory.load(inventoryPath, findings);
    if (trusted !== null) Inventory.compare(trusted, releases, findings);
  }

  const blocking =
    findings.hasErrors || (publicationMode && findings.hasPublicationErrors);
  if (blocking) {
    report(findings, options.json);
    return 1;
  }

  if (options.bootstrapInventoryPath !== null) {
    Inventory.write(options.bootstrapInventoryPath, releases.values());
    console.error(`Wrote initial published inventory: ${resolve(options.bootstrapInventoryPath)}`);
  }

  if (options.snapshotDirectory !== null) {
    const snapshot = SnapshotExporter.build(releases, decisions, specsCommit, {
      taxonomy,
      discovery: { ...model, reports },
      websiteCommit: options.websiteSha ?? "unknown",
    });
    SnapshotExporter.write(options.snapshotDirectory, snapshot);
    console.error(
      `Wrote snapshot: ${resolve(join(options.snapshotDirectory, "snapshot.json"))}`,
    );
  }

  if (options.json) {
    const payload = {
      ok: !blocking,
      collection: resolve(options.collection),
      releases: releases.size,
      findings: findings.ordered().map((finding) => ({
        Code: finding.code,
        Severity: finding.severity,
        File: finding.file,
        Path: finding.path,
        Message: finding.message,
        Expected: finding.expected,
        Actual: finding.actual,
      })),
    };
    console.log(JSON.stringify(payload, null, 2));
  } else {
    report(findings, false);
    if (!findings.hasErrors) {
      const catalogText = isDirectory(join(options.collection, "catalog"))
        ? "catalog checked"
        : "catalog absent (warnings)";
      console.log(`Validated ${releases.size} release(s); ${catalogText}.`);
    }
  }
  return 0;
}

process.exitCode = run(process.argv.slice(2));
