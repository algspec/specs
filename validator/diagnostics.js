// Collects validator findings and renders them in a stable, source-ordered form.
// Not responsible for parsing TOML or deciding whether a collection may publish.
// Shared by the file, catalog and inventory validators.
import { compareOrdinal } from "./ordering.js";

const MAX_INT32 = 2147483647;

function makeFinding(code, severity, file, path, message, values) {
  return {
    code,
    severity,
    file,
    path,
    message,
    line: values.line ?? null,
    column: values.column ?? null,
    expected: values.expected ?? null,
    actual: values.actual ?? null,
  };
}

function compareFindings(left, right) {
  const fileOrder = compareOrdinal(left.file, right.file);
  if (fileOrder !== 0) return fileOrder;
  const leftLine = left.line ?? MAX_INT32;
  const rightLine = right.line ?? MAX_INT32;
  if (leftLine !== rightLine) return leftLine - rightLine;
  const leftColumn = left.column ?? MAX_INT32;
  const rightColumn = right.column ?? MAX_INT32;
  if (leftColumn !== rightColumn) return leftColumn - rightColumn;
  const codeOrder = compareOrdinal(left.code, right.code);
  if (codeOrder !== 0) return codeOrder;
  return compareOrdinal(left.path, right.path);
}

export class Findings {
  constructor() {
    this.items = [];
  }

  get hasErrors() {
    return this.items.some((finding) => finding.severity === "error");
  }

  get hasPublicationErrors() {
    return this.items.some(
      (finding) => finding.severity === "error" || finding.severity === "publication",
    );
  }

  error(code, file, path, message, values = {}) {
    this.items.push(makeFinding(code, "error", file, path, message, values));
  }

  publication(code, file, path, message, expected = null, actual = null) {
    this.items.push(
      makeFinding(code, "publication", file, path, message, { expected, actual }),
    );
  }

  warning(code, file, path, message, expected = null, actual = null) {
    this.items.push(makeFinding(code, "warning", file, path, message, { expected, actual }));
  }

  ordered() {
    return [...this.items].sort(compareFindings);
  }
}
