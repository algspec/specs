// Implements the AlgSpec 1.1 scalar rules, closed-record checks and reference tables over Tomlyn models.
// Not responsible for section semantics, catalog policy, snapshots or file inventory.
// Used by SpecFileValidator while validating one release file.
using System.Globalization;
using System.Text.RegularExpressions;
using Tomlyn.Model;

namespace AlgSpec.Validator;

internal static partial class TomlRules
{
    public static readonly string[] Statuses = ["draft", "reviewed", "reproduced", "withdrawn"];
    public static readonly string[] Implementations = ["trivial", "easy", "moderate", "hard", "expert"];
    public static readonly string[] Supersessions = ["unknown", "none-known", "partial", "general"];
    public static readonly string[] RelationKinds = ["superseded-by", "supersedes", "alternative", "variant-of", "component-of", "uses"];
    public static readonly string[] PerformanceBases = ["measured", "published", "analytical", "judgment"];
    public static readonly string[] CheckKinds = ["example", "property", "differential", "statistical", "numerical", "concurrency", "recovery", "benchmark", "review"];
    public static readonly string[] SourceKinds = ["paper", "book", "standard", "software", "dataset", "benchmark", "article", "other"];
    public static readonly string[] Metrics = ["latency", "throughput", "memory", "storage", "bandwidth", "speedup", "energy", "error-rate", "allocations"];
    public static readonly string[] Statistics = ["single", "mean", "median", "p90", "p95", "p99", "minimum", "maximum", "capacity", "range"];

    public static readonly Dictionary<string, string[]> MetricUnits = new(StringComparer.Ordinal)
    {
        ["latency"] = ["ns", "us", "ms", "s"],
        ["throughput"] = ["ops/s", "items/s", "bytes/s"],
        ["memory"] = ["bytes", "bytes/item"],
        ["storage"] = ["bytes", "bytes/item"],
        ["bandwidth"] = ["bytes/s"],
        ["speedup"] = ["ratio"],
        ["energy"] = ["J", "J/op"],
        ["error-rate"] = ["fraction"],
        ["allocations"] = ["count", "count/op"],
    };

    public static void CheckKeys(TomlTable table, string path, Findings findings, string file, IReadOnlySet<string> allowed, IEnumerable<string>? required = null)
    {
        foreach (var key in table.Keys)
        {
            if (!allowed.Contains(key))
            {
                findings.Error("unknown-key", file, path == "" ? key : $"{path}/{key}", $"Unknown key '{key}'.");
            }
        }
        if (required is null) return;
        foreach (var key in required)
        {
            if (!table.ContainsKey(key))
            {
                findings.Error("missing-field", file, path == "" ? key : $"{path}/{key}", $"Missing required field '{key}'.");
            }
        }
    }

    public static bool IsText(string? value)
    {
        if (string.IsNullOrEmpty(value)) return false;
        var meaningful = false;
        foreach (var c in value)
        {
            if (c == '\t' || c == '\r' || c == '\n' || c == ' ') continue;
            if (c < 0x20 || c == 0x7F) return false;
            meaningful = true;
        }
        return meaningful;
    }

    public static bool IsLine(string? value)
    {
        if (value is null || !IsText(value)) return false;
        if (value.Any(c => c is '\t' or '\r' or '\n')) return false;
        return value.Length > 0 && value[0] != ' ' && value[^1] != ' ';
    }

    public static bool IsId(string? value) => value is not null && IdRegex().IsMatch(value);

    public static bool IsVersion(string? value)
    {
        if (value is null) return false;
        var parts = value.Split('.');
        if (parts.Length != 3) return false;
        foreach (var part in parts)
        {
            if (part.Length == 0) return false;
            if (part.Length > 1 && part[0] == '0') return false;
            if (!part.All(char.IsAsciiDigit)) return false;
            if (!int.TryParse(part, NumberStyles.None, CultureInfo.InvariantCulture, out var number) || number < 0 || number > 2147483647) return false;
        }
        return true;
    }

    public static bool IsDate(string? value)
    {
        if (value is null || !DateRegex().IsMatch(value)) return false;
        return DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _);
    }

    public static bool IsLicense(string? value) => value is not null && LicenseRegex().IsMatch(value);
    public static bool IsLanguage(string? value) => value is not null && LanguageRegex().IsMatch(value);

    public static bool IsFiniteNumber(object? value) => value switch
    {
        long or int => true,
        double d => double.IsFinite(d),
        float f => float.IsFinite(f),
        _ => false,
    };

    public static double? AsDouble(object? value) => value switch
    {
        long l => l,
        int i => i,
        double d when double.IsFinite(d) => d,
        float f when float.IsFinite(f) => f,
        _ => null,
    };

    public static bool IsInteger(object? value) => value is long or int;

    public static bool HasControlCharacters(string value) => value.Any(c => (c < 0x20 && c is not ('\t' or '\r' or '\n')) || c == 0x7F);

    public static List<string>? TextArray(TomlTable table, string key, string path, Findings findings, string file, bool required)
    {
        if (!table.TryGetValue(key, out var raw))
        {
            if (required) findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}'.");
            return null;
        }
        if (raw is not TomlArray array || array.Count == 0)
        {
            findings.Error("invalid-type", file, $"{path}/{key}", $"'{key}' must be a nonempty array of text values.");
            return null;
        }
        var result = new List<string>();
        for (var i = 0; i < array.Count; i++)
        {
            if (array[i] is not string s || !IsText(s))
            {
                findings.Error("invalid-type", file, $"{path}/{key}/{i}", $"'{key}' item must be text.");
                continue;
            }
            if (HasControlCharacters(s))
            {
                findings.Error("invalid-text", file, $"{path}/{key}/{i}", $"'{key}' item contains a forbidden control character.");
                continue;
            }
            if (result.Contains(s, StringComparer.Ordinal))
            {
                findings.Error("duplicate-value", file, $"{path}/{key}/{i}", $"Duplicate value in '{key}'.");
                continue;
            }
            result.Add(s);
        }
        return result;
    }

    public static List<string>? LineArray(TomlTable table, string key, string path, Findings findings, string file, bool required, bool nonempty = true)
    {
        var values = TextArray(table, key, path, findings, file, required);
        if (values is null) return null;
        for (var i = 0; i < values.Count; i++)
        {
            if (!IsLine(values[i]))
                findings.Error("invalid-line", file, $"{path}/{key}/{i}", $"'{key}' item must be a single line without surrounding spaces.");
        }
        return values;
    }

    public static List<string>? IdArray(TomlTable table, string key, string path, Findings findings, string file, bool required)
    {
        var values = TextArray(table, key, path, findings, file, required);
        if (values is null) return null;
        for (var i = 0; i < values.Count; i++)
        {
            if (!IsId(values[i]))
                findings.Error("invalid-id", file, $"{path}/{key}/{i}", $"'{key}' item is not a valid ID.", actual: values[i]);
        }
        return values;
    }

    public static List<string>? EnumArray(TomlTable table, string key, string path, Findings findings, string file, bool required, string[] allowed)
    {
        var values = LineArray(table, key, path, findings, file, required);
        if (values is null) return null;
        for (var i = 0; i < values.Count; i++)
        {
            if (!allowed.Contains(values[i], StringComparer.Ordinal))
                findings.Error("invalid-enum", file, $"{path}/{key}/{i}", $"'{key}' item is not an allowed value.", string.Join(", ", allowed), values[i]);
        }
        return values;
    }

    public static string? StringValue(TomlTable table, string key, string path, Findings findings, string file, bool required, bool line = false)
    {
        if (!table.TryGetValue(key, out var raw))
        {
            if (required) findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}'.");
            return null;
        }
        if (raw is not string value)
        {
            findings.Error("invalid-type", file, $"{path}/{key}", $"'{key}' must be a string.");
            return null;
        }
        if (line ? !IsLine(value) : !IsText(value))
        {
            findings.Error(line ? "invalid-line" : "invalid-text", file, $"{path}/{key}", $"'{key}' is not valid {(line ? "single-line" : "text")} content.");
            return null;
        }
        if (HasControlCharacters(value))
        {
            findings.Error("invalid-text", file, $"{path}/{key}", $"'{key}' contains a forbidden control character.");
            return null;
        }
        return value;
    }

    public static string? EnumValue(TomlTable table, string key, string path, Findings findings, string file, bool required, string[] allowed)
    {
        var value = StringValue(table, key, path, findings, file, required, line: true);
        if (value is null) return null;
        if (!allowed.Contains(value, StringComparer.Ordinal))
        {
            findings.Error("invalid-enum", file, $"{path}/{key}", $"'{key}' is not an allowed value.", string.Join(", ", allowed), value);
            return null;
        }
        return value;
    }

    public static long? IntValue(TomlTable table, string key, string path, Findings findings, string file, bool required, long min = long.MinValue, long max = long.MaxValue)
    {
        if (!table.TryGetValue(key, out var raw))
        {
            if (required) findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}'.");
            return null;
        }
        if (raw is not long value)
        {
            findings.Error("invalid-type", file, $"{path}/{key}", $"'{key}' must be an integer.");
            return null;
        }
        if (value < min || value > max)
        {
            findings.Error("out-of-range", file, $"{path}/{key}", $"'{key}' is outside its permitted range.");
            return null;
        }
        return value;
    }

    public static bool? BoolValue(TomlTable table, string key, string path, Findings findings, string file, bool required)
    {
        if (!table.TryGetValue(key, out var raw))
        {
            if (required) findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}'.");
            return null;
        }
        if (raw is not bool value)
        {
            findings.Error("invalid-type", file, $"{path}/{key}", $"'{key}' must be a boolean.");
            return null;
        }
        return value;
    }

    public static string? DateValue(TomlTable table, string key, string path, Findings findings, string file, bool required, string? notAfter = null)
    {
        var value = StringValue(table, key, path, findings, file, required, line: true);
        if (value is null) return null;
        if (!IsDate(value))
        {
            findings.Error("invalid-date", file, $"{path}/{key}", $"'{key}' must be a quoted Gregorian date in YYYY-MM-DD form.");
            return null;
        }
        if (notAfter is not null && IsDate(notAfter) && string.CompareOrdinal(value, notAfter) > 0)
            findings.Error("date-order", file, $"{path}/{key}", $"'{key}' must not exceed spec.updated.", expected: $"<= {notAfter}", actual: value);
        return value;
    }

    public static List<TomlTable>? RecordArray(TomlTable table, string key, string path, Findings findings, string file, bool required)
    {
        if (!table.TryGetValue(key, out var raw))
        {
            if (required) findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}'.");
            return null;
        }
        if (raw is TomlTableArray records)
        {
            if (records.Count == 0)
            {
                findings.Error("empty-array", file, $"{path}/{key}", $"'{key}' must contain at least one record.");
                return null;
            }
            return records.ToList();
        }
        if (raw is TomlArray array)
        {
            if (array.Count == 0)
            {
                findings.Error("empty-array", file, $"{path}/{key}", $"'{key}' must contain at least one record.");
                return null;
            }
            var result = new List<TomlTable>();
            for (var i = 0; i < array.Count; i++)
            {
                if (array[i] is TomlTable item) result.Add(item);
                else findings.Error("invalid-type", file, $"{path}/{key}/{i}", $"'{key}' item must be a record.");
            }
            return result;
        }
        findings.Error("invalid-type", file, $"{path}/{key}", $"'{key}' must be an array of records.");
        return null;
    }

    public static TomlTable? TableValue(TomlTable table, string key, string path, Findings findings, string file, bool required)
    {
        if (!table.TryGetValue(key, out var raw))
        {
            if (required) findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}'.");
            return null;
        }
        if (raw is TomlTable value) return value;
        findings.Error("invalid-type", file, $"{path}/{key}", $"'{key}' must be a table.");
        return null;
    }

    public static Dictionary<string, TomlTable> IndexRecords(IEnumerable<TomlTable>? records, string listName, string path, Findings findings, string file)
    {
        var index = new Dictionary<string, TomlTable>(StringComparer.Ordinal);
        if (records is null) return index;
        var i = 0;
        foreach (var record in records)
        {
            if (record.TryGetValue("id", out var raw) && raw is string id && IsId(id))
            {
                if (!index.TryAdd(id, record))
                    findings.Error("duplicate-id", file, $"{path}/{i}/id", $"Duplicate {listName} id '{id}'.");
            }
            i++;
        }
        return index;
    }

    public static bool HasTextArrayValue(IReadOnlyDictionary<string, TomlTable> tables, string id, string key, string value)
    {
        if (!tables.TryGetValue(id, out var table)) return false;
        return table.TryGetValue(key, out var raw) && raw is TomlArray array && array.Any(item => item is string s && s == value);
    }

    public static bool ContainsEmptyOnlyNone(TomlTable table, string key, string path, Findings findings, string file, bool required)
    {
        var values = TextArray(table, key, path, findings, file, required);
        if (values is null) return false;
        if (values.Contains("none", StringComparer.Ordinal) && (values.Count != 1 || values[0] != "none"))
        {
            findings.Error("invalid-none", file, $"{path}/{key}", "The literal 'none' is permitted only as the sole array value.");
            return false;
        }
        return true;
    }

    [GeneratedRegex("^[a-z][a-z0-9]*(-[a-z0-9]+)*$", RegexOptions.CultureInvariant)]
    private static partial Regex IdRegex();

    [GeneratedRegex("^[A-Za-z0-9][A-Za-z0-9.+-]{0,95}$", RegexOptions.CultureInvariant)]
    private static partial Regex LicenseRegex();

    [GeneratedRegex("^[a-z]{2,3}(-[A-Z]{2})?$", RegexOptions.CultureInvariant)]
    private static partial Regex LanguageRegex();

    [GeneratedRegex("^[0-9]{4}-[0-9]{2}-[0-9]{2}$", RegexOptions.CultureInvariant)]
    private static partial Regex DateRegex();
}
