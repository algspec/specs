// Loads, compares and writes the trusted published-release inventory keyed by ID and version.
// Not responsible for parsing TOML or deciding editorial eligibility.
// Used by the CLI before a snapshot or deployment may be produced.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { compareOrdinal } from "./ordering.js";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function stringField(item, key) {
  return Object.hasOwn(item, key) && typeof item[key] === "string" ? item[key] : null;
}

function integerField(item) {
  if (!Object.hasOwn(item, "bytes") || item.bytes === null) return -1;
  const value = item.bytes;
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new TypeError("The JSON value could not be converted to System.Int64.");
  }
  return value;
}

function load(filePath, findings) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    findings.error(
      "inventory-missing",
      filePath,
      "",
      "The established published inventory is unavailable.",
    );
    return null;
  }
  try {
    const root = JSON.parse(readFileSync(filePath, "utf8"));
    if (!isPlainObject(root) || !isPlainObject(root.releases)) {
      findings.error(
        "inventory-shape",
        filePath,
        "releases",
        "Inventory must contain a releases object.",
      );
      return null;
    }
    const result = new Map();
    for (const [pairKey, item] of Object.entries(root.releases)) {
      if (!isPlainObject(item)) {
        findings.error(
          "inventory-shape",
          filePath,
          pairKey,
          "Inventory entry must be an object.",
        );
        continue;
      }
      const id = stringField(item, "id");
      const version = stringField(item, "version");
      const sha256 = stringField(item, "sha256");
      const publicPath = stringField(item, "publicPath");
      const format = stringField(item, "format");
      const bytes = integerField(item);
      if (
        id === null ||
        version === null ||
        sha256 === null ||
        publicPath === null ||
        format === null ||
        bytes < 0
      ) {
        findings.error(
          "inventory-entry",
          filePath,
          pairKey,
          "Inventory entry is missing required fields.",
        );
        continue;
      }
      const key = `${id}@${version}`;
      if (key !== pairKey) {
        findings.error(
          "inventory-key",
          filePath,
          pairKey,
          "Inventory key must equal id@version.",
          key,
          pairKey,
        );
      } else if (result.has(key)) {
        findings.error("inventory-duplicate", filePath, pairKey, "Duplicate inventory key.");
      } else {
        result.set(key, { id, version, bytes, sha256, publicPath, format });
      }
    }
    return result;
  } catch (error) {
    findings.error(
      "inventory-json",
      filePath,
      "",
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

function compare(trusted, current, findings) {
  for (const [key, entry] of trusted) {
    if (!current.has(key)) {
      findings.error(
        "release-removed",
        "inventory",
        key,
        "A published release is missing from the collection.",
        entry.publicPath,
        "missing",
      );
      continue;
    }
    const release = current.get(key);
    if (`${release.identity.id}@${release.identity.version}` !== key) {
      findings.error(
        "release-reassigned",
        release.sourcePath,
        "spec/id",
        "Release identity changed.",
        key,
        `${release.identity.id}@${release.identity.version}`,
      );
    }
    if (release.sha256 !== entry.sha256) {
      findings.error(
        "release-changed",
        release.sourcePath,
        "bytes",
        "Published release bytes changed. Publish a new version instead.",
        entry.sha256,
        release.sha256,
      );
    }
    if (release.bytes !== entry.bytes) {
      findings.error(
        "release-changed",
        release.sourcePath,
        "bytes",
        "Published release byte count changed.",
        String(entry.bytes),
        String(release.bytes),
      );
    }
    const expectedPublic = publicPath(release.identity.id, release.identity.version);
    if (entry.publicPath !== expectedPublic) {
      findings.error(
        "release-path-changed",
        "inventory",
        key,
        "Published public path changed.",
        entry.publicPath,
        expectedPublic,
      );
    }
  }
}

function publicPath(id, version) {
  return `/specs/${id}-${version}.toml`;
}

function write(filePath, releases) {
  const directory = dirname(resolve(filePath));
  if (directory.length > 0) mkdirSync(directory, { recursive: true });
  const releaseNodes = {};
  const ordered = [...releases].sort((left, right) => {
    const idOrder = compareOrdinal(left.identity.id, right.identity.id);
    if (idOrder !== 0) return idOrder;
    return compareOrdinal(left.identity.version, right.identity.version);
  });
  for (const release of ordered) {
    const key = `${release.identity.id}@${release.identity.version}`;
    releaseNodes[key] = {
      id: release.identity.id,
      version: release.identity.version,
      format: release.identity.format,
      bytes: release.bytes,
      sha256: release.sha256,
      publicPath: publicPath(release.identity.id, release.identity.version),
      sourcePath: release.sourcePath,
    };
  }
  const root = { schemaVersion: 1, releases: releaseNodes };
  writeFileSync(filePath, `${JSON.stringify(root, null, 2)}\n`);
}

export const Inventory = { load, compare, publicPath, write };
