// Migrates current active releases to Algorithm Specification 1.3.
// Idempotent: a collection whose current release is already format 1.3 (or withdrawn) is skipped.
// Only the authorized [spec] metadata fields and the matching catalog recommendation are changed.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parse as parseToml } from "smol-toml";

const MIGRATION_CHANGE =
  "Migrated to Algorithm Specification 1.3. Updated publication status and added independent AI and human review date fields. No changes to algorithm behavior.";
const DATE_PATTERN = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;

function localDateString(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function isValidDate(value) {
  const match = DATE_PATTERN.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const lengths = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= lengths[month - 1];
}

function parseVersion(version) {
  const parts = String(version).split(".");
  if (parts.length !== 3) return null;
  const values = parts.map((part) => (/^(0|[1-9][0-9]*)$/.test(part) ? Number(part) : NaN));
  if (values.some((value) => !Number.isSafeInteger(value) || value < 0 || value > 2147483647)) {
    return null;
  }
  return values;
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] < b[index] ? -1 : 1;
  }
  return 0;
}

function bumpPatch(version) {
  const parts = parseVersion(version);
  if (parts === null) throw new Error(`Invalid version '${version}'.`);
  const next = [parts[0], parts[1], parts[2] + 1];
  if (next[2] > 2147483647) throw new Error(`Version overflow for '${version}'.`);
  return next.join(".");
}

function tomlString(value) {
  return JSON.stringify(value);
}

function lineBody(segment) {
  if (segment.endsWith("\r\n")) return segment.slice(0, -2);
  if (segment.endsWith("\n")) return segment.slice(0, -1);
  return segment;
}

function lineEnding(segment) {
  if (segment.endsWith("\r\n")) return "\r\n";
  if (segment.endsWith("\n")) return "\n";
  return "";
}

function replaceSpecField(lines, key, value) {
  const pattern = new RegExp(`^([ \\t]*)${key}[ \\t]*=`);
  let found = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (pattern.test(lineBody(lines[index]))) {
      if (found !== -1) throw new Error(`Duplicate spec field '${key}'.`);
      found = index;
    }
  }
  if (found === -1) throw new Error(`Missing spec field '${key}'.`);
  const ending = lineEnding(lines[found]);
  lines[found] = `${key} = ${tomlString(value)}${ending}`;
  return found;
}

function migrationText(sourceText, id, nextVersion, updated) {
  const lines = sourceText.split(/(?<=\n)/);
  const newline = sourceText.includes("\r\n") ? "\r\n" : "\n";
  let start = -1;
  let end = lines.length;
  for (let index = 0; index < lines.length; index += 1) {
    const body = lineBody(lines[index]).trim();
    if (body === "[spec]") {
      if (start !== -1) throw new Error("Duplicate [spec] table.");
      start = index;
      continue;
    }
    if (start !== -1 && /^\[/.test(body)) {
      end = index;
      break;
    }
  }
  if (start === -1) throw new Error("Missing [spec] table.");

  const specLines = lines.slice(start, end);
  replaceSpecField(specLines, "format", "1.3");
  replaceSpecField(specLines, "format_url", "https://algspec.org/formats/1.3/");
  replaceSpecField(specLines, "version", nextVersion);
  replaceSpecField(
    specLines,
    "canonical_url",
    `https://algspec.org/specs/${id}-${nextVersion}.toml`,
  );
  const statusIndex = replaceSpecField(specLines, "status", "published");
  replaceSpecField(specLines, "updated", updated);
  replaceSpecField(specLines, "change", MIGRATION_CHANGE);

  let hasIndependent = specLines.some((line) =>
    /^[ \t]*independent_ai_review[ \t]*=/.test(lineBody(line)),
  );
  let hasHuman = specLines.some((line) => /^[ \t]*human_review[ \t]*=/.test(lineBody(line)));
  if (hasIndependent) replaceSpecField(specLines, "independent_ai_review", "");
  if (hasHuman) replaceSpecField(specLines, "human_review", "");
  if (!hasIndependent || !hasHuman) {
    const statusLine = specLines[statusIndex];
    const ending = lineEnding(statusLine) || newline;
    const insertions = [];
    if (!hasIndependent) insertions.push(`independent_ai_review = ""${newline}`);
    if (!hasHuman) insertions.push(`human_review = ""${newline}`);
    specLines.splice(statusIndex + 1, 0, ...insertions);
  }

  const nextLines = [...lines.slice(0, start), ...specLines, ...lines.slice(end)];
  return nextLines.join("");
}

function discoverCurrentReleases(entriesRoot) {
  const groups = new Map();
  for (const entry of readdirSync(entriesRoot, { withFileTypes: true }).sort((left, right) =>
    left.name.localeCompare(right.name),
  )) {
    if (!entry.isDirectory()) continue;
    const directory = join(entriesRoot, entry.name);
    const files = readdirSync(directory)
      .filter((name) => name.endsWith(".toml"))
      .sort();
    const releases = [];
    for (const fileName of files) {
      const fullPath = join(directory, fileName);
      if (!statSync(fullPath).isFile()) continue;
      const text = readFileSync(fullPath, "utf8");
      const parsed = parseToml(text, { integersAsBigInt: true });
      const spec = parsed?.spec;
      if (spec === null || typeof spec !== "object" || Array.isArray(spec)) {
        throw new Error(`Missing [spec] table in ${fullPath}.`);
      }
      const id = spec.id;
      const version = spec.version;
      if (typeof id !== "string" || typeof version !== "string") {
        throw new Error(`Invalid spec identity in ${fullPath}.`);
      }
      releases.push({
        id,
        version,
        format: spec.format,
        status: spec.status,
        fullPath,
        fileName,
        text,
      });
    }
    if (releases.length > 0) {
      releases.sort((left, right) => compareVersions(left.version, right.version));
      groups.set(entry.name, releases);
    }
  }
  return groups;
}

function updateCatalog(collectionRoot, id, nextVersion) {
  const catalogPath = join(collectionRoot, "catalog", `${id}.json`);
  if (!existsSync(catalogPath)) {
    throw new Error(`Missing catalog record for '${id}'.`);
  }
  const text = readFileSync(catalogPath, "utf8");
  const record = JSON.parse(text);
  record.recommended_version = nextVersion;
  record.preview_version = null;
  const nextText = `${JSON.stringify(record, null, 2)}\n`;
  if (nextText === text) return false;
  writeFileSync(catalogPath, nextText);
  return true;
}

export function migrateCollection(collectionRoot, options = {}) {
  const root = resolve(collectionRoot);
  const updated = options.date ?? localDateString();
  if (!isValidDate(updated)) {
    throw new Error(`Migration date must use YYYY-MM-DD: '${updated}'.`);
  }
  const entriesRoot = join(root, "entries");
  if (!existsSync(entriesRoot) || !statSync(entriesRoot).isDirectory()) {
    throw new Error(`Entries directory not found: ${entriesRoot}`);
  }

  const summary = {
    migrated: [],
    skipped: [],
    errors: [],
  };
  const groups = discoverCurrentReleases(entriesRoot);
  for (const [directoryName, releases] of groups) {
    const current = releases[releases.length - 1];
    const id = current.id;
    try {
      if (id !== directoryName) {
        throw new Error(`Directory '${directoryName}' does not match spec.id '${id}'.`);
      }
      if (current.format === "1.3") {
        summary.skipped.push({ id, version: current.version, reason: "already format 1.3" });
        continue;
      }
      if (current.status === "withdrawn") {
        summary.skipped.push({ id, version: current.version, reason: "current release withdrawn" });
        continue;
      }
      const nextVersion = bumpPatch(current.version);
      const nextPath = join(root, "entries", id, `${id}-${nextVersion}.toml`);
      if (existsSync(nextPath)) {
        summary.skipped.push({
          id,
          version: current.version,
          reason: `target release ${nextVersion} already exists`,
        });
        continue;
      }
      const nextText = migrationText(current.text, id, nextVersion, updated);
      if (options.dryRun) {
        summary.migrated.push({ id, from: current.version, to: nextVersion, dryRun: true });
        continue;
      }
      writeFileSync(nextPath, nextText, { flag: "wx" });
      const catalogChanged = updateCatalog(root, id, nextVersion);
      summary.migrated.push({
        id,
        from: current.version,
        to: nextVersion,
        catalogChanged,
      });
    } catch (error) {
      summary.errors.push({
        id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return summary;
}

function main(argv) {
  const args = [...argv];
  let date = null;
  let dryRun = false;
  const positional = [];
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === "--date") {
      date = args[index + 1] ?? null;
      index += 1;
    } else if (args[index] === "--dry-run") {
      dryRun = true;
    } else {
      positional.push(args[index]);
    }
  }
  if (positional.length > 1 || (args.includes("--date") && date === null)) {
    console.error(
      "Usage: node scripts/migrate-format-1.3.mjs [collection] [--date YYYY-MM-DD] [--dry-run]",
    );
    return 2;
  }
  const collectionRoot = positional[0] ?? ".";
  let summary;
  try {
    summary = migrateCollection(collectionRoot, { date: date ?? undefined, dryRun });
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  for (const item of summary.migrated) {
    console.log(
      `migrate ${item.id}: ${item.from} -> ${item.to}${dryRun ? " (dry run)" : ""}`,
    );
  }
  for (const item of summary.skipped) {
    console.log(`skip ${item.id}@${item.version}: ${item.reason}`);
  }
  for (const item of summary.errors) {
    console.error(`error ${item.id}: ${item.message}`);
  }
  console.log(
    `Migration ${dryRun ? "dry run: " : ""}${summary.migrated.length} migrated, ${summary.skipped.length} skipped, ${summary.errors.length} error(s).`,
  );
  return summary.errors.length > 0 ? 1 : 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
