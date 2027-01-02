// Implements the AlgSpec 1.1–1.4 scalar rules, closed-record checks and reference tables over parsed TOML models.
// Not responsible for section semantics, catalog policy, snapshots or file inventory.
// Used by SpecFileValidator while validating one release file.
const ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const MAX_ID_LENGTH = 64;
const LICENSE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9.+-]{0,95}$/;
const LANGUAGE_PATTERN = /^[a-z]{2,3}(-[A-Z]{2})?$/;
const DATE_PATTERN = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/;
const INT64_MIN = -9223372036854775808n;
const INT64_MAX = 9223372036854775807n;
const MAX_INT32_VALUE = 2147483647;

export const statuses = ["draft", "reviewed", "reproduced", "withdrawn"];
export const statuses13 = ["draft", "published", "withdrawn"];
export const implementations = ["trivial", "easy", "moderate", "hard", "expert"];
export const supersessions = ["unknown", "none-known", "partial", "general"];
export const relationKinds = [
  "superseded-by",
  "supersedes",
  "alternative",
  "variant-of",
  "component-of",
  "uses",
];
export const relationKinds12 = [
  ...relationKinds,
  "complements",
  "derived-from",
  "specialization-of",
  "generalization-of",
  "compared-with",
  "inspired-by",
];
export const performanceBases = ["measured", "published", "analytical", "judgment"];
export const checkKinds = [
  "example",
  "property",
  "differential",
  "statistical",
  "numerical",
  "concurrency",
  "recovery",
  "benchmark",
  "review",
];
export const sourceKinds = [
  "paper",
  "book",
  "standard",
  "software",
  "dataset",
  "benchmark",
  "article",
  "other",
];
export const metrics = [
  "latency",
  "throughput",
  "memory",
  "storage",
  "bandwidth",
  "speedup",
  "energy",
  "error-rate",
  "allocations",
];
export const statistics = [
  "single",
  "mean",
  "median",
  "p90",
  "p95",
  "p99",
  "minimum",
  "maximum",
  "capacity",
  "range",
];
export const metricUnits = {
  latency: ["ns", "us", "ms", "s"],
  throughput: ["ops/s", "items/s", "bytes/s"],
  memory: ["bytes", "bytes/item"],
  storage: ["bytes", "bytes/item"],
  bandwidth: ["bytes/s"],
  speedup: ["ratio"],
  energy: ["J", "J/op"],
  "error-rate": ["fraction"],
  allocations: ["count", "count/op"],
};
export const unitValues = [
  ...new Set(Object.values(metricUnits).flat()),
];

export const randomnessResultCorrectness = [
  "exact",
  "approximate",
  "one-sided-error",
  "two-sided-error",
];
export const randomnessPhases = ["construction", "query", "update", "continuous"];
export const randomnessRuntimeGuarantees = [
  "worst-case",
  "expected",
  "high-probability",
  "amortized",
];
export const randomnessSpaceGuarantees = ["fixed", "bounded", "expected", "high-probability"];
export const randomnessFailureDetection = ["detectable", "undetectable", "impossible"];
export const randomnessFailureRecovery = ["retry", "rebuild", "fallback", "accept-error"];
export const randomnessReproducibility = ["deterministic-seed", "nondeterministic"];
export const randomnessErrorConfigurability = ["fixed", "configurable", "adaptive"];

export function isTomlTable(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function childPath(path, key) {
  return path === "" ? key : `${path}/${key}`;
}

export function addUnique(set, value) {
  if (set.has(value)) return false;
  set.add(value);
  return true;
}

export function checkKeys(table, path, findings, file, allowed, required = null) {
  const containsKey = (key) =>
    typeof allowed.has === "function" ? allowed.has(key) : allowed.includes(key);
  for (const key of Object.keys(table)) {
    if (!containsKey(key)) {
      findings.error(
        "unknown-key",
        file,
        childPath(path, key),
        `Unknown key '${key}'.`,
      );
    }
  }
  if (required === null) return;
  for (const key of required) {
    if (!Object.hasOwn(table, key)) {
      findings.error(
        "missing-field",
        file,
        childPath(path, key),
        `Missing required field '${key}'.`,
      );
    }
  }
}

export function isText(value) {
  if (typeof value !== "string" || value.length === 0) return false;
  let meaningful = false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code === 0x09 || code === 0x0d || code === 0x0a || code === 0x20) continue;
    if (code < 0x20 || code === 0x7f) return false;
    meaningful = true;
  }
  return meaningful;
}

function isLine(value) {
  if (typeof value !== "string" || !isText(value)) return false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code === 0x09 || code === 0x0d || code === 0x0a) return false;
  }
  return value.length > 0 && value[0] !== " " && value[value.length - 1] !== " ";
}

export function isId(value) {
  return typeof value === "string" && value.length <= MAX_ID_LENGTH && ID_PATTERN.test(value);
}

export function isVersion(value) {
  if (typeof value !== "string") return false;
  const parts = value.split(".");
  if (parts.length !== 3) return false;
  for (const part of parts) {
    if (part.length === 0) return false;
    if (part.length > 1 && part[0] === "0") return false;
    for (let index = 0; index < part.length; index += 1) {
      const code = part.charCodeAt(index);
      if (code < 0x30 || code > 0x39) return false;
    }
    const number = Number(part);
    if (!Number.isSafeInteger(number) || number < 0 || number > MAX_INT32_VALUE) return false;
  }
  return true;
}

function isLeapYear(year) {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function isDate(value) {
  if (typeof value !== "string") return false;
  const match = DATE_PATTERN.exec(value);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  const monthLengths = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  return day <= monthLengths[month - 1];
}

export function isLicense(value) {
  return typeof value === "string" && LICENSE_PATTERN.test(value);
}

export function isLanguage(value) {
  return typeof value === "string" && LANGUAGE_PATTERN.test(value);
}

function hasControlCharacters(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    const allowed =
      code === 0x09 || code === 0x0a || code === 0x0d;
    if ((code < 0x20 && !allowed) || code === 0x7f) return true;
  }
  return false;
}

export function textArray(table, key, path, findings, file, required) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const raw = table[key];
  if (!Array.isArray(raw) || raw.length === 0) {
    findings.error(
      "invalid-type",
      file,
      `${path}/${key}`,
      `'${key}' must be a nonempty array of text values.`,
    );
    return null;
  }
  const result = [];
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index];
    if (typeof item !== "string" || !isText(item)) {
      findings.error(
        "invalid-type",
        file,
        `${path}/${key}/${index}`,
        `'${key}' item must be text.`,
      );
      continue;
    }
    if (hasControlCharacters(item)) {
      findings.error(
        "invalid-text",
        file,
        `${path}/${key}/${index}`,
        `'${key}' item contains a forbidden control character.`,
      );
      continue;
    }
    if (result.includes(item)) {
      findings.error(
        "duplicate-value",
        file,
        `${path}/${key}/${index}`,
        `Duplicate value in '${key}'.`,
      );
      continue;
    }
    result.push(item);
  }
  return result;
}

export function lineArray(table, key, path, findings, file, required) {
  const values = textArray(table, key, path, findings, file, required);
  if (values === null) return null;
  for (let index = 0; index < values.length; index += 1) {
    if (!isLine(values[index])) {
      findings.error(
        "invalid-line",
        file,
        `${path}/${key}/${index}`,
        `'${key}' item must be a single line without surrounding spaces.`,
      );
    }
  }
  return values;
}

export function idArray(table, key, path, findings, file, required) {
  const values = textArray(table, key, path, findings, file, required);
  if (values === null) return null;
  for (let index = 0; index < values.length; index += 1) {
    if (!isId(values[index])) {
      findings.error(
        "invalid-id",
        file,
        `${path}/${key}/${index}`,
        `'${key}' item is not a valid ID.`,
        { actual: values[index] },
      );
    }
  }
  return values;
}

export function enumArray(table, key, path, findings, file, required, allowed) {
  const values = lineArray(table, key, path, findings, file, required);
  if (values === null) return null;
  for (let index = 0; index < values.length; index += 1) {
    if (!allowed.includes(values[index])) {
      findings.error(
        "invalid-enum",
        file,
        `${path}/${key}/${index}`,
        `'${key}' item is not an allowed value.`,
        { expected: allowed.join(", "), actual: values[index] },
      );
    }
  }
  return values;
}

export function stringValue(table, key, path, findings, file, required, line = false) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const value = table[key];
  if (typeof value !== "string") {
    findings.error("invalid-type", file, `${path}/${key}`, `'${key}' must be a string.`);
    return null;
  }
  if (line ? !isLine(value) : !isText(value)) {
    findings.error(
      line ? "invalid-line" : "invalid-text",
      file,
      `${path}/${key}`,
      `'${key}' is not valid ${line ? "single-line" : "text"} content.`,
    );
    return null;
  }
  if (hasControlCharacters(value)) {
    findings.error(
      "invalid-text",
      file,
      `${path}/${key}`,
      `'${key}' contains a forbidden control character.`,
    );
    return null;
  }
  return value;
}

export function enumValue(table, key, path, findings, file, required, allowed) {
  const value = stringValue(table, key, path, findings, file, required, true);
  if (value === null) return null;
  if (!allowed.includes(value)) {
    findings.error(
      "invalid-enum",
      file,
      `${path}/${key}`,
      `'${key}' is not an allowed value.`,
      { expected: allowed.join(", "), actual: value },
    );
    return null;
  }
  return value;
}

export function intValue(
  table,
  key,
  path,
  findings,
  file,
  required,
  min = INT64_MIN,
  max = INT64_MAX,
) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const value = table[key];
  if (typeof value !== "bigint") {
    findings.error("invalid-type", file, `${path}/${key}`, `'${key}' must be an integer.`);
    return null;
  }
  if (value < min || value > max) {
    findings.error(
      "out-of-range",
      file,
      `${path}/${key}`,
      `'${key}' is outside its permitted range.`,
    );
    return null;
  }
  return value;
}

export function boolValue(table, key, path, findings, file, required) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const value = table[key];
  if (typeof value !== "boolean") {
    findings.error("invalid-type", file, `${path}/${key}`, `'${key}' must be a boolean.`);
    return null;
  }
  return value;
}

export function dateValue(table, key, path, findings, file, required, notAfter = null) {
  const value = stringValue(table, key, path, findings, file, required, true);
  if (value === null) return null;
  if (!isDate(value)) {
    findings.error(
      "invalid-date",
      file,
      `${path}/${key}`,
      `'${key}' must be a quoted Gregorian date in YYYY-MM-DD form.`,
    );
    return null;
  }
  if (notAfter !== null && isDate(notAfter) && value > notAfter) {
    findings.error(
      "date-order",
      file,
      `${path}/${key}`,
      `'${key}' must not exceed spec.updated.`,
      { expected: `<= ${notAfter}`, actual: value },
    );
  }
  return value;
}

export function blankDateValue(table, key, path, findings, file, required, notAfter = null) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const value = table[key];
  if (typeof value !== "string") {
    findings.error(
      "invalid-type",
      file,
      `${path}/${key}`,
      `'${key}' must be a string.`,
    );
    return null;
  }
  if (value === "") return "";
  if (!isDate(value)) {
    findings.error(
      "invalid-date",
      file,
      `${path}/${key}`,
      `'${key}' must be empty or a quoted Gregorian date in YYYY-MM-DD form.`,
    );
    return null;
  }
  if (notAfter !== null && isDate(notAfter) && value > notAfter) {
    findings.error(
      "date-order",
      file,
      `${path}/${key}`,
      `'${key}' must not exceed spec.updated.`,
      { expected: `<= ${notAfter}`, actual: value },
    );
  }
  return value;
}

export function recordArray(table, key, path, findings, file, required) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const raw = table[key];
  if (!Array.isArray(raw)) {
    findings.error(
      "invalid-type",
      file,
      `${path}/${key}`,
      `'${key}' must be an array of records.`,
    );
    return null;
  }
  if (raw.length === 0) {
    findings.error(
      "empty-array",
      file,
      `${path}/${key}`,
      `'${key}' must contain at least one record.`,
    );
    return null;
  }
  const result = [];
  for (let index = 0; index < raw.length; index += 1) {
    if (isTomlTable(raw[index])) result.push(raw[index]);
    else {
      findings.error(
        "invalid-type",
        file,
        `${path}/${key}/${index}`,
        `'${key}' item must be a record.`,
      );
    }
  }
  return result;
}

export function tableValue(table, key, path, findings, file, required) {
  if (!Object.hasOwn(table, key)) {
    if (required) {
      findings.error("missing-field", file, `${path}/${key}`, `Missing required field '${key}'.`);
    }
    return null;
  }
  const value = table[key];
  if (isTomlTable(value)) return value;
  findings.error("invalid-type", file, `${path}/${key}`, `'${key}' must be a table.`);
  return null;
}

