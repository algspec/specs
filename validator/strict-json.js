// Validates fixture JSON strictly against RFC 8259 and reports duplicate keys and unsafe numbers as findings.
// Not responsible for TOML parsing, fixture execution or reference checks.
// Called by SpecFileValidator for each embedded case input and expected payload.
const SAFE_INTEGER_MIN = -9007199254740991n;
const SAFE_INTEGER_MAX = 9007199254740991n;
const MAX_DEPTH = 64;

export class JsonSyntaxError extends Error {}

class JsonReader {
  constructor(text) {
    this.text = text;
    this.index = 0;
    this.issues = [];
  }

  atEnd() {
    return this.index >= this.text.length;
  }

  fail(message) {
    throw new JsonSyntaxError(message);
  }

  skipWhitespace() {
    while (!this.atEnd()) {
      const code = this.text.charCodeAt(this.index);
      if (code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d) {
        this.index += 1;
      } else {
        break;
      }
    }
  }

  addIssue(code, message) {
    this.issues.push({ code, message });
  }

  readValue(depth) {
    this.skipWhitespace();
    if (this.atEnd()) this.fail("Expected a JSON value.");
    if (depth > MAX_DEPTH) this.fail("The maximum configured depth has been exceeded.");
    const char = this.text[this.index];
    if (char === "{") return this.readObject(depth);
    if (char === "[") return this.readArray(depth);
    if (char === '"') return this.readString();
    if (char === "t") return this.readLiteral("true");
    if (char === "f") return this.readLiteral("false");
    if (char === "n") return this.readLiteral("null");
    if (char === "-" || isDigit(char)) return this.readNumber();
    this.fail(`Unexpected character '${char}'.`);
  }

  readLiteral(word) {
    if (!this.text.startsWith(word, this.index)) this.fail("Invalid literal.");
    this.index += word.length;
  }

  readObject(depth) {
    this.index += 1;
    this.skipWhitespace();
    if (this.text[this.index] === "}") {
      this.index += 1;
      return;
    }
    const names = new Set();
    for (;;) {
      this.skipWhitespace();
      if (this.text[this.index] !== '"') this.fail("Property name must be a string.");
      const name = this.readString();
      if (names.has(name)) {
        this.addIssue("duplicate-json-key", `Duplicate JSON object key '${name}'.`);
      } else {
        names.add(name);
      }
      this.skipWhitespace();
      if (this.text[this.index] !== ":") this.fail("Expected ':' after property name.");
      this.index += 1;
      this.readValue(depth + 1);
      this.skipWhitespace();
      const separator = this.text[this.index];
      if (separator === ",") {
        this.index += 1;
        continue;
      }
      if (separator === "}") {
        this.index += 1;
        return;
      }
      this.fail("Expected ',' or '}' after object value.");
    }
  }

  readArray(depth) {
    this.index += 1;
    this.skipWhitespace();
    if (this.text[this.index] === "]") {
      this.index += 1;
      return;
    }
    for (;;) {
      this.readValue(depth + 1);
      this.skipWhitespace();
      const separator = this.text[this.index];
      if (separator === ",") {
        this.index += 1;
        continue;
      }
      if (separator === "]") {
        this.index += 1;
        return;
      }
      this.fail("Expected ',' or ']' after array value.");
    }
  }

  readString() {
    this.index += 1;
    let value = "";
    for (;;) {
      if (this.atEnd()) this.fail("Unterminated string.");
      const code = this.text.charCodeAt(this.index);
      if (code === 0x22) {
        this.index += 1;
        return value;
      }
      if (code < 0x20) this.fail("Unescaped control character in string.");
      if (code === 0x5c) {
        this.index += 1;
        value += this.readEscape();
        continue;
      }
      if (code >= 0xd800 && code <= 0xdbff) {
        const next = this.text.charCodeAt(this.index + 1);
        if (next < 0xdc00 || next > 0xdfff) this.fail("Unpaired surrogate character in string.");
        value += this.text.slice(this.index, this.index + 2);
        this.index += 2;
        continue;
      }
      if (code >= 0xdc00 && code <= 0xdfff) {
        this.fail("Unpaired surrogate character in string.");
      }
      value += this.text[this.index];
      this.index += 1;
    }
  }

  readEscape() {
    if (this.atEnd()) this.fail("Unterminated escape sequence.");
    const escape = this.text[this.index];
    this.index += 1;
    const simple = {
      '"': '"',
      "\\": "\\",
      "/": "/",
      b: "\b",
      f: "\f",
      n: "\n",
      r: "\r",
      t: "\t",
    };
    if (Object.hasOwn(simple, escape)) return simple[escape];
    if (escape !== "u") this.fail("Invalid escape sequence.");
    return this.readUnicodeEscape();
  }

  readHex4() {
    if (this.index + 4 > this.text.length) this.fail("Incomplete Unicode escape.");
    let value = 0;
    for (let offset = 0; offset < 4; offset += 1) {
      const digit = hexValue(this.text.charCodeAt(this.index));
      if (digit < 0) this.fail("Invalid Unicode escape.");
      value = value * 16 + digit;
      this.index += 1;
    }
    return value;
  }

  readUnicodeEscape() {
    const first = this.readHex4();
    if (first >= 0xdc00 && first <= 0xdfff) this.fail("Unpaired surrogate escape.");
    if (first < 0xd800 || first > 0xdbff) return String.fromCharCode(first);
    if (this.text[this.index] !== "\\" || this.text[this.index + 1] !== "u") {
      this.fail("Unpaired surrogate escape.");
    }
    this.index += 2;
    const second = this.readHex4();
    if (second < 0xdc00 || second > 0xdfff) this.fail("Unpaired surrogate escape.");
    const codePoint = 0x10000 + ((first - 0xd800) << 10) + (second - 0xdc00);
    return String.fromCodePoint(codePoint);
  }

  readNumber() {
    const start = this.index;
    if (this.text[this.index] === "-") this.index += 1;
    if (this.text[this.index] === "0") {
      this.index += 1;
    } else if (isDigit(this.text[this.index]) && this.text[this.index] !== "0") {
      while (isDigit(this.text[this.index])) this.index += 1;
    } else {
      this.fail("Invalid number.");
    }
    let fractional = false;
    let exponent = false;
    if (this.text[this.index] === ".") {
      fractional = true;
      this.index += 1;
      if (!isDigit(this.text[this.index])) this.fail("Invalid fraction.");
      while (isDigit(this.text[this.index])) this.index += 1;
    }
    if (this.text[this.index] === "e" || this.text[this.index] === "E") {
      exponent = true;
      this.index += 1;
      if (this.text[this.index] === "+" || this.text[this.index] === "-") this.index += 1;
      if (!isDigit(this.text[this.index])) this.fail("Invalid exponent.");
      while (isDigit(this.text[this.index])) this.index += 1;
    }
    const raw = this.text.slice(start, this.index);
    if (fractional || exponent) {
      if (!Number.isFinite(Number(raw))) {
        this.addIssue(
          "invalid-fixture-number",
          "Fixture number must convert to finite binary64.",
        );
      }
      return;
    }
    const value = BigInt(raw);
    if (value < SAFE_INTEGER_MIN || value > SAFE_INTEGER_MAX) {
      this.addIssue(
        "invalid-fixture-integer",
        "Fixture integer token exceeds the safe JSON integer range.",
      );
    }
  }
}

function isDigit(char) {
  return typeof char === "string" && char >= "0" && char <= "9";
}

function hexValue(code) {
  if (code >= 0x30 && code <= 0x39) return code - 0x30;
  if (code >= 0x41 && code <= 0x46) return code - 0x41 + 10;
  if (code >= 0x61 && code <= 0x66) return code - 0x61 + 10;
  return -1;
}

export function inspectJson(text) {
  const reader = new JsonReader(text);
  reader.readValue(0);
  reader.skipWhitespace();
  if (!reader.atEnd()) reader.fail("Additional text encountered after finished reading JSON content.");
  return reader.issues;
}
