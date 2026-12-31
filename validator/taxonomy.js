// Loads and validates the controlled vocabulary and capability registries used for discovery.
// Not responsible for release TOML validation, catalog selection or website rendering.
// Shared by catalog validation and snapshot export.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { TextDecoder } from "node:util";

export const TERM_DIMENSIONS = ["task", "domain", "technique", "input", "tag"];
const CAPABILITY_KEY_PATTERN = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
const ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonemptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isLine(value) {
  return isNonemptyString(value) && !/[\t\r\n]/.test(value) && value.trim() === value;
}

function readJson(filePath, relativePath, findings) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(readFileSync(filePath));
    return JSON.parse(text);
  } catch (error) {
    findings.error(
      "taxonomy-json",
      relativePath,
      "",
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

function stringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

export function loadTaxonomy(collectionRoot, findings, extension = "") {
  const termsPath = join(collectionRoot, "taxonomy", "terms.json");
  const capabilitiesPath = join(collectionRoot, "taxonomy", "capabilities.json");
  const terms = new Map(TERM_DIMENSIONS.map((dimension) => [dimension, new Map()]));
  const synonyms = new Map(TERM_DIMENSIONS.map((dimension) => [dimension, new Map()]));
  const capabilities = new Map();
  const capabilityTasks = new Map();
  const context = {
    terms,
    synonyms,
    termsVersion: null,
    capabilitiesVersion: null,
    capabilities,
    capabilityTasks,
    registeredTerms: [],
    resolveTerm(dimension, id) {
      if (typeof id !== "string") return id;
      return synonyms.get(dimension)?.get(id) ?? id;
    },
    resolveTask(id) {
      if (typeof id !== "string") return id;
      return synonyms.get("task").get(id) ?? id;
    },
    isRegisteredTerm(dimension, id) {
      return terms.get(dimension)?.has(id) ?? false;
    },
    capabilityForTask(taskId) {
      return capabilityTasks.get(taskId) ?? [];
    },
  };

  if (existsSync(termsPath) && statSync(termsPath).isFile()) {
    const relativePath = relative(collectionRoot, termsPath).replaceAll("\\", "/");
    const root = readJson(termsPath, relativePath, findings);
    if (root !== null) {
      if (!isObject(root) || typeof root.version !== "string" || !Array.isArray(root.terms)) {
        findings.error(
          "taxonomy-shape",
          relativePath,
          "",
          "Taxonomy terms registry must contain version and terms.",
        );
      } else {
        context.termsVersion = root.version;
        let index = 0;
        for (const item of root.terms) {
          const path = `terms/${index}`;
          index += 1;
          if (!isObject(item)) {
            findings.error("taxonomy-entry", relativePath, path, "Term must be an object.");
            continue;
          }
          const allowed = new Set([
            "dimension",
            "id",
            "label",
            "definition",
            "synonyms",
            "phrases",
            "question",
            "output",
            "example",
          ]);
          for (const key of Object.keys(item)) {
            if (!allowed.has(key)) {
              findings.error(
                "taxonomy-unknown-key",
                relativePath,
                `${path}/${key}`,
                `Unknown term key '${key}'.`,
              );
            }
          }
          const dimension = item.dimension;
          const id = item.id;
          if (!TERM_DIMENSIONS.includes(dimension)) {
            findings.error(
              "taxonomy-dimension",
              relativePath,
              `${path}/dimension`,
              `Term dimension must be one of ${TERM_DIMENSIONS.join(", ")}.`,
            );
            continue;
          }
          if (typeof id !== "string" || id.length > 64 || !ID_PATTERN.test(id)) {
            findings.error(
              "taxonomy-id",
              relativePath,
              `${path}/id`,
              "Term id must be a valid AlgSpec ID.",
              { actual: id },
            );
            continue;
          }
          if (!isLine(item.label)) {
            findings.error(
              "taxonomy-label",
              relativePath,
              `${path}/label`,
              "Term label must be a nonempty single line.",
            );
          }
          if (!isNonemptyString(item.definition)) {
            findings.error(
              "taxonomy-definition",
              relativePath,
              `${path}/definition`,
              "Term definition must be nonempty text.",
            );
          }
          let termSynonyms = [];
          if (Object.hasOwn(item, "synonyms")) {
            if (!stringArray(item.synonyms) || item.synonyms.some((value) => !ID_PATTERN.test(value))) {
              findings.error(
                "taxonomy-synonyms",
                relativePath,
                `${path}/synonyms`,
                "Term synonyms must be an array of valid AlgSpec IDs.",
              );
            } else if (new Set(item.synonyms).size !== item.synonyms.length) {
              findings.error(
                "taxonomy-duplicate-synonym",
                relativePath,
                `${path}/synonyms`,
                "Term synonyms must be unique.",
              );
            } else {
              termSynonyms = [...item.synonyms];
            }
          }
          let phrases = [];
          if (Object.hasOwn(item, "phrases")) {
            if (!stringArray(item.phrases) || item.phrases.some((value) => !isLine(value))) {
              findings.error(
                "taxonomy-phrases",
                relativePath,
                `${path}/phrases`,
                "Term phrases must be an array of nonempty single lines.",
              );
            } else if (new Set(item.phrases).size !== item.phrases.length) {
              findings.error(
                "taxonomy-duplicate-phrase",
                relativePath,
                `${path}/phrases`,
                "Term phrases must be unique.",
              );
            } else {
              phrases = [...item.phrases];
            }
          }
          for (const key of ["question", "output", "example"]) {
            if (Object.hasOwn(item, key) && !isNonemptyString(item[key])) {
              findings.error(
                "taxonomy-text",
                relativePath,
                `${path}/${key}`,
                `Term ${key} must be nonempty text.`,
              );
            }
          }
          const dimensionTerms = terms.get(dimension);
          if (dimensionTerms.has(id)) {
            findings.error(
              "taxonomy-duplicate",
              relativePath,
              `${path}/id`,
              `Duplicate ${dimension} term '${id}'.`,
            );
            continue;
          }
          const record = {
            dimension,
            id,
            label: isLine(item.label) ? item.label : id,
            definition: isNonemptyString(item.definition) ? item.definition : "",
            synonyms: termSynonyms,
            phrases,
            ...(isNonemptyString(item.question) ? { question: item.question } : {}),
            ...(isNonemptyString(item.output) ? { output: item.output } : {}),
            ...(isNonemptyString(item.example) ? { example: item.example } : {}),
            sourcePath: relativePath,
          };
          dimensionTerms.set(id, record);
          context.registeredTerms.push(record);
        }

        // Resolve synonyms only after all canonical terms are known so remapping is detectable.
        for (const record of context.registeredTerms) {
          const dimensionTerms = terms.get(record.dimension);
          const synonymMap = synonyms.get(record.dimension);
          for (const synonym of record.synonyms) {
            const path = `${record.dimension}/${record.id}/synonyms`;
            if (synonym === record.id) {
              findings.error(
                "taxonomy-synonym-loop",
                record.sourcePath,
                path,
                `Synonym '${synonym}' cannot map a canonical term to itself.`,
              );
            } else if (dimensionTerms.has(synonym)) {
              findings.error(
                "taxonomy-canonical-remap",
                record.sourcePath,
                path,
                `Synonym '${synonym}' is a canonical term and cannot be remapped.`,
              );
            } else if (synonymMap.has(synonym)) {
              findings.error(
                "taxonomy-synonym-conflict",
                record.sourcePath,
                path,
                `Synonym '${synonym}' maps to more than one preferred term.`,
              );
            } else {
              synonymMap.set(synonym, record.id);
            }
          }
        }
      }
    }
  }

  if (existsSync(capabilitiesPath) && statSync(capabilitiesPath).isFile()) {
    const relativePath = relative(collectionRoot, capabilitiesPath).replaceAll("\\", "/");
    const root = readJson(capabilitiesPath, relativePath, findings);
    if (root !== null) {
      if (
        !isObject(root) ||
        typeof root.version !== "string" ||
        !Array.isArray(root.capabilities)
      ) {
        findings.error(
          "capability-registry-shape",
          relativePath,
          "",
          "Capability registry must contain version and capabilities.",
        );
      } else {
        context.capabilitiesVersion = root.version;
        let index = 0;
        for (const item of root.capabilities) {
          const path = `capabilities/${index}`;
          index += 1;
          const allowed = new Set([
            "key",
            "definition",
            "tasks",
            "label",
            "synonyms",
            "phrases",
          ]);
          if (!isObject(item)) {
            findings.error(
              "capability-registry-entry",
              relativePath,
              path,
              "Capability registry entries must be objects.",
            );
            continue;
          }
          for (const key of Object.keys(item)) {
            if (!allowed.has(key)) {
              findings.error(
                "capability-registry-unknown-key",
                relativePath,
                `${path}/${key}`,
                `Unknown capability registry key '${key}'.`,
              );
            }
          }
          if (
            typeof item.key !== "string" ||
            item.key.length > 64 ||
            !CAPABILITY_KEY_PATTERN.test(item.key) ||
            !isNonemptyString(item.definition) ||
            !stringArray(item.tasks) ||
            item.tasks.length === 0 ||
            new Set(item.tasks).size !== item.tasks.length
          ) {
            findings.error(
              "capability-registry-entry",
              relativePath,
              path,
              "Capability registry entries require key, definition and a nonempty unique tasks array.",
            );
            continue;
          }
          if (capabilities.has(item.key)) {
            findings.error(
              "capability-registry-duplicate",
              relativePath,
              path,
              `Duplicate capability key '${item.key}'.`,
            );
            continue;
          }
          const resolvedTasks = [
            ...new Set(item.tasks.map((task) => context.resolveTask(task))),
          ].sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
          const record = {
            key: item.key,
            definition: item.definition,
            tasks: resolvedTasks,
            label: isLine(item.label) ? item.label : humanize(item.key),
            synonyms: stringArray(item.synonyms) ? [...item.synonyms] : [],
            phrases: stringArray(item.phrases) ? [...item.phrases] : [],
            sourcePath: relativePath,
          };
          capabilities.set(record.key, record);
          for (const task of resolvedTasks) {
            if (!capabilityTasks.has(task)) capabilityTasks.set(task, []);
            capabilityTasks.get(task).push(record.key);
          }
        }
        for (const keys of capabilityTasks.values()) keys.sort();
      }
    }
  }
  void extension;
  return context;
}

export function humanize(key) {
  const text = String(key).replaceAll("_", " ").replaceAll("-", " ").trim();
  return text.length === 0 ? String(key) : text[0].toUpperCase() + text.slice(1);
}

export function resolveReleaseTasks(taxonomy, release) {
  const rawTasks =
    isObject(release.raw?.classification) && Array.isArray(release.raw.classification.tasks)
      ? release.raw.classification.tasks.filter((task) => typeof task === "string")
      : [];
  const seen = new Set();
  const resolved = [];
  for (const task of rawTasks) {
    const preferred = taxonomy.resolveTask(task);
    if (!seen.has(preferred)) {
      seen.add(preferred);
      resolved.push(preferred);
    }
  }
  return resolved;
}

export function validateReleaseCapabilities(taxonomy, releases, findings, forPublication) {
  if (taxonomy.capabilities.size === 0) return;
  for (const release of releases.values()) {
    const capabilities = release.raw.capabilities;
    if (!isObject(capabilities)) continue;
    const tasks = resolveReleaseTasks(taxonomy, release);
    for (const key of Object.keys(capabilities)) {
      const path = `capabilities/${key}`;
      const registered = taxonomy.capabilities.get(key);
      if (registered === undefined) {
        findings.publication(
          "unregistered-capability",
          release.sourcePath,
          path,
          `Capability key '${key}' is not registered in taxonomy/capabilities.json.`,
        );
      } else if (!tasks.some((task) => registered.tasks.includes(task))) {
        findings.publication(
          "inapplicable-capability",
          release.sourcePath,
          path,
          `Capability key '${key}' has no applicable task match for this entry.`,
        );
      }
    }
    const flags = capabilities;
    const contradictions = [
      ["supports_atomic_batch_updates", "supports_batch_updates"],
      ["supports_negative_edge_weights", "supports_edge_weights"],
      ["guarantees_wait_freedom", "guarantees_lock_freedom"],
    ];
    for (const [affirmative, prerequisite] of contradictions) {
      if (flags[affirmative] === true && flags[prerequisite] === false) {
        findings.warning(
          "contradictory-capability-claims",
          release.sourcePath,
          `capabilities/${affirmative}`,
          `Capability '${affirmative}' is true while '${prerequisite}' is false.`,
          prerequisite,
          affirmative,
        );
      }
    }
  }
  void forPublication;
}
