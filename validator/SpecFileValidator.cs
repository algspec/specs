// Validates one AlgSpec 1.1 TOML release against the closed schema and cross-record rules.
// Not responsible for catalog selection, byte inventory or generated routes.
// Called by Program for each entry file discovered in a collection.
using System.Text;
using System.Text.Json;
using Tomlyn;
using Tomlyn.Model;

namespace AlgSpec.Validator;

public sealed record SpecIdentity(
    string Id,
    string Version,
    string Status,
    string Title,
    string Summary,
    string Format,
    string FormatUrl,
    string CanonicalUrl,
    string Updated,
    string License,
    string FileName);

public sealed record ParsedRelease(
    string SourcePath,
    string FileName,
    TomlTable Raw,
    SpecIdentity Identity,
    int Bytes,
    string Sha256);

public static class SpecFileValidator
{
    private const string ExpectedFormat = "1.1";
    private const string ExpectedFormatUrl = "https://algspec.org/formats/1.1/";
    private const string CanonicalPrefix = "https://algspec.org/specs/";

    private static readonly string[] RootKeys = ["spec", "classification", "assessment", "relations", "contract", "parameters", "method", "invariants", "operations", "complexity", "costs", "performance", "observations", "checks", "cases", "sources", "reviews"];
    private static readonly string[] RootRequired = ["spec", "classification", "assessment", "contract", "method", "invariants", "operations", "complexity", "costs", "performance", "checks"];
    private static readonly string[] SpecKeys = ["format", "format_url", "id", "version", "canonical_url", "title", "summary", "status", "language", "updated", "authors", "license", "origin", "maintainers", "change", "withdrawal"];
    private static readonly string[] SpecRequired = ["format", "format_url", "id", "version", "title", "summary", "status", "language", "updated", "authors", "license", "origin"];
    private static readonly string[] ClassificationKeys = ["kind", "domains", "tasks", "techniques", "inputs", "access", "execution", "properties", "aliases", "tags", "resources", "maturity"];
    private static readonly string[] ClassificationRequired = ["kind", "domains", "tasks", "techniques", "inputs", "access", "execution", "properties"];
    private static readonly string[] AccessValues = ["sequential", "random-access", "streaming", "external-memory", "distributed", "in-memory"];
    private static readonly string[] ExecutionValues = ["serial", "parallel", "concurrent", "distributed", "simd", "gpu"];
    private static readonly string[] PropertyValues = ["deterministic", "randomized", "exact", "approximate", "online", "offline", "stable", "unstable", "in-place", "out-of-place", "persistent", "mutable", "immutable", "incremental", "adaptive"];
    private static readonly string[] ResourceValues = ["cpu", "memory", "bandwidth", "storage", "network", "energy", "latency"];
    private static readonly string[] KindValues = ["algorithm", "data-structure", "algorithm-family", "computational-protocol"];
    private static readonly string[] MaturityValues = ["experimental", "established", "historical", "unknown"];
    private static readonly string[] AssessmentKeys = ["applications", "avoid", "strengths", "drawbacks", "implementation", "difficulty_reason", "failure_modes", "supersession", "selection_advice", "prerequisites", "maintenance", "portability"];
    private static readonly string[] AssessmentRequired = ["applications", "avoid", "strengths", "drawbacks", "implementation", "difficulty_reason", "failure_modes", "supersession"];
    private static readonly string[] MaintenanceValues = ["low", "moderate", "high", "unknown"];
    private static readonly string[] RelationKeys = ["kind", "target", "entry", "version", "reason", "conditions", "sources"];
    private static readonly string[] RelationRequired = ["kind", "target", "reason"];
    private static readonly string[] ContractKeys = ["inputs", "outputs", "preconditions", "postconditions", "errors", "edge_cases", "freedom", "randomness", "accuracy", "concurrency", "persistence"];
    private static readonly string[] ContractRequired = ["inputs", "outputs", "preconditions", "postconditions", "errors", "edge_cases", "freedom"];
    private static readonly string[] ParameterKeys = ["id", "type", "meaning", "min", "max", "min_open", "max_open", "choices", "default", "guidance"];
    private static readonly string[] ParameterRequired = ["id", "type", "meaning"];
    private static readonly string[] ParameterTypes = ["integer", "real", "boolean", "choice", "string"];
    private static readonly string[] MethodKeys = ["state", "steps", "correctness", "pitfalls", "optimizations", "implementation_notes", "example"];
    private static readonly string[] MethodRequired = ["state", "steps", "correctness", "pitfalls"];
    private static readonly string[] InvariantKeys = ["id", "statement", "when"];
    private static readonly string[] OperationKeys = ["id", "behavior", "invariants", "steps", "errors"];
    private static readonly string[] OperationRequired = ["id", "behavior", "invariants"];
    private static readonly string[] ComplexityKeys = ["symbols", "model", "space", "reason"];
    private static readonly string[] CostKeys = ["operation", "worst", "typical", "best", "expected", "amortized", "auxiliary", "io"];
    private static readonly string[] CostRequired = ["operation", "worst", "typical"];
    private static readonly string[] PerformanceKeys = ["id", "operation", "basis", "workload", "environment", "expectation", "bottlenecks", "sensitivity", "comparison", "evidence", "limitations", "sources", "implementation", "protocol", "runs", "date"];
    private static readonly string[] PerformanceRequired = ["id", "operation", "basis", "workload", "environment", "expectation", "bottlenecks", "sensitivity", "comparison", "evidence", "limitations"];
    private static readonly string[] ObservationKeys = ["scenario", "metric", "unit", "statistic", "value", "low", "high", "scope", "samples"];
    private static readonly string[] ObservationRequired = ["scenario", "metric", "unit", "statistic", "scope"];
    private static readonly string[] CheckKeys = ["id", "operations", "kind", "procedure", "acceptance", "invariants", "cases", "seed"];
    private static readonly string[] CheckRequired = ["id", "operations", "kind", "procedure", "acceptance"];
    private static readonly string[] CaseKeys = ["id", "operation", "input", "expected", "error", "note"];
    private static readonly string[] CaseRequired = ["id", "operation", "input"];
    private static readonly string[] SourceKeys = ["id", "kind", "title", "locator", "authors", "year", "note"];
    private static readonly string[] SourceRequired = ["id", "kind", "title", "locator"];
    private static readonly string[] ReviewKeys = ["id", "kind", "reviewer", "date", "result", "report", "independent", "implementation", "language", "checks"];
    private static readonly string[] ReviewRequired = ["id", "kind", "reviewer", "date", "result", "report", "independent"];
    private static readonly string[] ReviewKinds = ["editorial", "reproduction"];
    private static readonly string[] ReviewResults = ["pass", "fail", "inconclusive"];

    public static ParsedRelease? Validate(string fullPath, string collectionRoot, Findings findings, bool forPublication)
    {
        var relative = Path.GetRelativePath(collectionRoot, fullPath).Replace('\\', '/');
        var fileName = Path.GetFileName(fullPath);
        var bytes = File.ReadAllBytes(fullPath);
        string text;
        try { text = new System.Text.UTF8Encoding(false, true).GetString(bytes); }
        catch (DecoderFallbackException)
        {
            findings.Error("invalid-utf8", relative, "", "File is not valid UTF-8.");
            return null;
        }
        if (text.Length > 0 && text[0] == '\uFEFF') text = text[1..];

        var syntax = Toml.Parse(text, fullPath);
        if (syntax.HasErrors)
        {
            foreach (var diagnostic in syntax.Diagnostics)
                findings.Error("toml-syntax", relative, "", diagnostic.ToString());
            return null;
        }

        TomlTable root;
        try { root = syntax.ToModel(); }
        catch (Exception ex)
        {
            findings.Error("toml-model", relative, "", ex.Message);
            return null;
        }

        TomlRules.CheckKeys(root, "", findings, relative, RootKeys.ToHashSet(StringComparer.Ordinal), RootRequired);

        var identity = ValidateSpec(root, relative, fileName, findings, forPublication);
        if (identity is null) return null;
        var directoryName = Path.GetFileName(Path.GetDirectoryName(fullPath) ?? "");
        if (forPublication && !string.Equals(directoryName, identity.Id, StringComparison.Ordinal))
            findings.Publication("publication-directory-mismatch", relative, "spec/id", "Published releases must live in entries/<id>/ matching spec.id.", identity.Id, directoryName);

        ValidateClassification(root, relative, findings, out var properties, out var execution);
        ValidateAssessmentAndRelations(root, relative, findings, identity, out var relationTargets, out var relationSources);
        ValidateContract(root, relative, findings, properties, execution);
        ValidateParameters(root, relative, findings);
        ValidateMethodAndInvariants(root, relative, findings, out var invariantIds, out var operationIds);
        ValidateOperations(root, relative, findings, invariantIds, operationIds);
        ValidateComplexityAndCosts(root, relative, findings, operationIds);
        ValidatePerformance(root, relative, findings, operationIds, relationSources);
        ValidateObservations(root, relative, findings);
        ValidateChecksAndCases(root, relative, findings, operationIds, invariantIds, properties, execution);
        ValidateSources(root, relative, findings, relationSources);
        ValidateReviews(root, relative, findings, identity, properties, execution);

        var sha = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(bytes)).ToLowerInvariant();
        return new ParsedRelease(relative, fileName, root, identity, bytes.Length, sha);
    }

    private static SpecIdentity? ValidateSpec(TomlTable root, string file, string fileName, Findings findings, bool forPublication)
    {
        var spec = TomlRules.TableValue(root, "spec", "", findings, file, true);
        if (spec is null) return null;
        TomlRules.CheckKeys(spec, "spec", findings, file, SpecKeys.ToHashSet(StringComparer.Ordinal), SpecRequired);

        var format = TomlRules.StringValue(spec, "format", "spec", findings, file, true, line: true);
        if (format is not null && format != ExpectedFormat)
            findings.Error("unsupported-format", file, "spec/format", "Unsupported specification format.", ExpectedFormat, format);
        var formatUrl = TomlRules.StringValue(spec, "format_url", "spec", findings, file, true, line: true);
        if (formatUrl is not null && formatUrl != ExpectedFormatUrl)
            findings.Error("invalid-format-url", file, "spec/format_url", "format_url must use the exact 1.1 reference URL.", ExpectedFormatUrl, formatUrl);
        var id = TomlRules.StringValue(spec, "id", "spec", findings, file, true, line: true);
        if (id is not null && !TomlRules.IsId(id))
            findings.Error("invalid-id", file, "spec/id", "spec.id is not a valid AlgSpec ID.", actual: id);
        var version = TomlRules.StringValue(spec, "version", "spec", findings, file, true, line: true);
        if (version is not null && !TomlRules.IsVersion(version))
            findings.Error("invalid-version", file, "spec/version", "spec.version must be three decimal components without leading zeros.", actual: version);
        var status = TomlRules.EnumValue(spec, "status", "spec", findings, file, true, TomlRules.Statuses);
        var title = TomlRules.StringValue(spec, "title", "spec", findings, file, true, line: true);
        if (title is not null && (title.Length < 1 || title.Length > 160))
            findings.Error("invalid-length", file, "spec/title", "spec.title must contain 1 to 160 characters.");
        var summary = TomlRules.StringValue(spec, "summary", "spec", findings, file, true, line: true);
        if (summary is not null && (summary.Length < 1 || summary.Length > 400))
            findings.Error("invalid-length", file, "spec/summary", "spec.summary must contain 1 to 400 characters.");
        var language = TomlRules.StringValue(spec, "language", "spec", findings, file, true, line: true);
        if (language is not null && !TomlRules.IsLanguage(language))
            findings.Error("invalid-language", file, "spec/language", "spec.language must be a two or three letter code with optional region.");
        var updated = TomlRules.DateValue(spec, "updated", "spec", findings, file, true);
        _ = TomlRules.LineArray(spec, "authors", "spec", findings, file, true);
        if (spec.ContainsKey("maintainers")) _ = TomlRules.LineArray(spec, "maintainers", "spec", findings, file, false);
        var license = TomlRules.StringValue(spec, "license", "spec", findings, file, true, line: true);
        if (license is not null && !TomlRules.IsLicense(license))
            findings.Error("invalid-license", file, "spec/license", "spec.license is not a valid catalog license label.");
        _ = TomlRules.StringValue(spec, "origin", "spec", findings, file, true);
        if (spec.ContainsKey("change")) _ = TomlRules.StringValue(spec, "change", "spec", findings, file, false);
        if (status == "withdrawn")
            _ = TomlRules.StringValue(spec, "withdrawal", "spec", findings, file, true);
        else if (spec.ContainsKey("withdrawal"))
            findings.Error("forbidden-field", file, "spec/withdrawal", "spec.withdrawal is permitted only when status is 'withdrawn'.");

        string? canonical = null;
        if (spec.ContainsKey("canonical_url"))
            canonical = TomlRules.StringValue(spec, "canonical_url", "spec", findings, file, false, line: true);
        if (id is not null && version is not null)
        {
            var expectedName = id + "-" + version + ".toml";
            var expectedUrl = CanonicalPrefix + expectedName;
            if (canonical is null && status is not null && status != "draft")
                findings.Error("missing-canonical-url", file, "spec/canonical_url", "canonical_url is required for published releases.");
            if (canonical is not null && canonical != expectedUrl)
                findings.Error("invalid-canonical-url", file, "spec/canonical_url", "canonical_url does not identify this exact release.", expectedUrl, canonical);
            if (!string.Equals(fileName, expectedName, StringComparison.Ordinal))
                findings.Warning("filename-mismatch", file, "spec/id", "Local filename differs from the canonical release filename.", expectedName, fileName);
            if (forPublication)
            {
                if (canonical is null)
                    findings.Publication("publication-canonical-url-missing", file, "spec/canonical_url", "A catalog publication requires canonical_url even for a draft.");
                if (!string.Equals(fileName, expectedName, StringComparison.Ordinal))
                    findings.Publication("publication-filename-mismatch", file, "spec/id", "Published filename must equal the derived release filename.", expectedName, fileName);
            }
        }
        if (id is null || version is null || status is null || title is null || summary is null || format is null || formatUrl is null || updated is null || license is null)
            return null;
        return new SpecIdentity(id, version, status, title, summary, format, formatUrl, canonical ?? "", updated, license, fileName);
    }

    private static void ValidateClassification(TomlTable root, string file, Findings findings, out HashSet<string> properties, out List<string> execution)
    {
        properties = new(StringComparer.Ordinal);
        execution = new();
        var cls = TomlRules.TableValue(root, "classification", "", findings, file, true);
        if (cls is null) return;
        TomlRules.CheckKeys(cls, "classification", findings, file, ClassificationKeys.ToHashSet(StringComparer.Ordinal), ClassificationRequired);
        _ = TomlRules.EnumValue(cls, "kind", "classification", findings, file, true, KindValues);
        foreach (var key in new[] { "domains", "tasks", "techniques", "inputs" })
            _ = TomlRules.IdArray(cls, key, "classification", findings, file, true);
        _ = TomlRules.EnumArray(cls, "access", "classification", findings, file, true, AccessValues);
        execution = TomlRules.EnumArray(cls, "execution", "classification", findings, file, true, ExecutionValues) ?? execution;
        var props = TomlRules.EnumArray(cls, "properties", "classification", findings, file, true, PropertyValues) ?? new List<string>();
        properties = props.ToHashSet(StringComparer.Ordinal);
        if (cls.ContainsKey("aliases")) _ = TomlRules.LineArray(cls, "aliases", "classification", findings, file, false);
        if (cls.ContainsKey("tags")) _ = TomlRules.IdArray(cls, "tags", "classification", findings, file, false);
        if (cls.ContainsKey("resources")) _ = TomlRules.EnumArray(cls, "resources", "classification", findings, file, false, ResourceValues);
        if (cls.ContainsKey("maturity")) _ = TomlRules.EnumValue(cls, "maturity", "classification", findings, file, false, MaturityValues);
        if (props.Count(p => p == "deterministic" || p == "randomized") != 1)
            findings.Error("classification-conflict", file, "classification/properties", "Exactly one of 'deterministic' and 'randomized' is required.");
        CheckAtMostOne(props, "exact", "approximate", "classification/properties", file, findings);
        CheckAtMostOne(props, "online", "offline", "classification/properties", file, findings);
        CheckAtMostOne(props, "stable", "unstable", "classification/properties", file, findings);
        CheckAtMostOne(props, "in-place", "out-of-place", "classification/properties", file, findings);
        CheckAtMostOne(props, "mutable", "immutable", "classification/properties", file, findings);
    }

    private static void CheckAtMostOne(IEnumerable<string> values, string a, string b, string path, string file, Findings findings)
    {
        var set = values.ToHashSet(StringComparer.Ordinal);
        if (set.Contains(a) && set.Contains(b))
            findings.Error("classification-conflict", file, path, $"Properties '{a}' and '{b}' cannot both apply.");
    }

    private static void ValidateAssessmentAndRelations(TomlTable root, string file, Findings findings, SpecIdentity identity, out HashSet<string> relationTargets, out HashSet<string> sourceRefs)
    {
        relationTargets = new(StringComparer.Ordinal);
        sourceRefs = new(StringComparer.Ordinal);
        var assessment = TomlRules.TableValue(root, "assessment", "", findings, file, true);
        string? supersession = null;
        if (assessment is not null)
        {
            TomlRules.CheckKeys(assessment, "assessment", findings, file, AssessmentKeys.ToHashSet(StringComparer.Ordinal), AssessmentRequired);
            foreach (var key in new[] { "applications", "avoid", "strengths", "drawbacks", "failure_modes" })
                _ = TomlRules.TextArray(assessment, key, "assessment", findings, file, true);
            _ = TomlRules.EnumValue(assessment, "implementation", "assessment", findings, file, true, TomlRules.Implementations);
            _ = TomlRules.StringValue(assessment, "difficulty_reason", "assessment", findings, file, true);
            supersession = TomlRules.EnumValue(assessment, "supersession", "assessment", findings, file, true, TomlRules.Supersessions);
            if (assessment.ContainsKey("selection_advice")) _ = TomlRules.StringValue(assessment, "selection_advice", "assessment", findings, file, false);
            if (assessment.ContainsKey("prerequisites")) _ = TomlRules.IdArray(assessment, "prerequisites", "assessment", findings, file, false);
            if (assessment.ContainsKey("maintenance")) _ = TomlRules.EnumValue(assessment, "maintenance", "assessment", findings, file, false, MaintenanceValues);
            if (assessment.ContainsKey("portability")) _ = TomlRules.StringValue(assessment, "portability", "assessment", findings, file, false);
        }

        var records = TomlRules.RecordArray(root, "relations", "", findings, file, false);
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var successorCount = 0;
        var index = 0;
        foreach (var relation in records ?? new List<TomlTable>())
        {
            var path = $"relations/{index}";
            TomlRules.CheckKeys(relation, path, findings, file, RelationKeys.ToHashSet(StringComparer.Ordinal), RelationRequired);
            var kind = TomlRules.EnumValue(relation, "kind", path, findings, file, true, TomlRules.RelationKinds);
            var target = TomlRules.StringValue(relation, "target", path, findings, file, true, line: true);
            _ = TomlRules.StringValue(relation, "reason", path, findings, file, true);
            if (relation.ContainsKey("conditions")) _ = TomlRules.StringValue(relation, "conditions", path, findings, file, false);
            if (relation.ContainsKey("entry"))
            {
                var entry = TomlRules.StringValue(relation, "entry", path, findings, file, false, line: true);
                if (entry is not null && !TomlRules.IsId(entry)) findings.Error("invalid-id", file, $"{path}/entry", "relation entry must be a valid ID.");
                if (relation.ContainsKey("version"))
                {
                    var rv = TomlRules.StringValue(relation, "version", path, findings, file, false, line: true);
                    if (rv is not null && !TomlRules.IsVersion(rv)) findings.Error("invalid-version", file, $"{path}/version", "relation version is invalid.");
                }
                if (entry is not null && target is not null) relationTargets.Add(entry);
            }
            else if (relation.ContainsKey("version"))
                findings.Error("forbidden-field", file, $"{path}/version", "A relation version is permitted only with an entry link.");
            if (kind is "superseded-by" or "supersedes")
            {
                successorCount++;
                if (!relation.ContainsKey("conditions"))
                    findings.Error("missing-field", file, $"{path}/conditions", $"A {kind} relation requires conditions.");
            }
            if (kind is "superseded-by" && target is not null) relationTargets.Add(target);
            if (kind is not null && target is not null && !seen.Add(kind + "\u0000" + target))
                findings.Error("duplicate-relation", file, path, "Duplicate relation kind and target pair.");
            if (relation.ContainsKey("sources"))
            {
                var refs = TomlRules.IdArray(relation, "sources", path, findings, file, false);
                foreach (var r in refs ?? new List<string>()) sourceRefs.Add(r);
            }
            index++;
        }
        if (supersession is "partial" or "general" && successorCount == 0)
            findings.Error("missing-successor", file, "assessment/supersession", "A partial or general supersession requires a successor relation.");
        if (supersession is "unknown" or "none-known" && successorCount > 0)
            findings.Error("unexpected-successor", file, "assessment/supersession", "A successor relation conflicts with the declared supersession value.");
        _ = identity;
    }

    private static void ValidateContract(TomlTable root, string file, Findings findings, HashSet<string> properties, List<string> execution)
    {
        var contract = TomlRules.TableValue(root, "contract", "", findings, file, true);
        if (contract is null) return;
        TomlRules.CheckKeys(contract, "contract", findings, file, ContractKeys.ToHashSet(StringComparer.Ordinal), ContractRequired);
        _ = TomlRules.StringValue(contract, "inputs", "contract", findings, file, true);
        _ = TomlRules.StringValue(contract, "outputs", "contract", findings, file, true);
        _ = TomlRules.TextArray(contract, "preconditions", "contract", findings, file, true);
        _ = TomlRules.TextArray(contract, "postconditions", "contract", findings, file, true);
        _ = TomlRules.TextArray(contract, "errors", "contract", findings, file, true);
        _ = TomlRules.TextArray(contract, "edge_cases", "contract", findings, file, true);
        _ = TomlRules.TextArray(contract, "freedom", "contract", findings, file, true);
        if (properties.Contains("randomized")) RequireText(contract, "randomness", "contract", file, findings);
        else if (contract.ContainsKey("randomness")) _ = TomlRules.StringValue(contract, "randomness", "contract", findings, file, false);
        if (properties.Contains("approximate")) RequireText(contract, "accuracy", "contract", file, findings);
        else if (contract.ContainsKey("accuracy")) _ = TomlRules.StringValue(contract, "accuracy", "contract", findings, file, false);
        if (execution.Any(e => e is "concurrent" or "distributed" or "parallel")) RequireText(contract, "concurrency", "contract", file, findings);
        else if (contract.ContainsKey("concurrency")) _ = TomlRules.StringValue(contract, "concurrency", "contract", findings, file, false);
        if (properties.Contains("persistent")) RequireText(contract, "persistence", "contract", file, findings);
        else if (contract.ContainsKey("persistence")) _ = TomlRules.StringValue(contract, "persistence", "contract", findings, file, false);
    }

    private static void RequireText(TomlTable table, string key, string path, string file, Findings findings)
    {
        if (!table.ContainsKey(key))
            findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}' for the declared classification.");
        else _ = TomlRules.StringValue(table, key, path, findings, file, true);
    }

    private static void ValidateParameters(TomlTable root, string file, Findings findings)
    {
        var records = TomlRules.RecordArray(root, "parameters", "", findings, file, false);
        if (records is null) return;
        var seen = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < records.Count; i++)
        {
            var p = records[i];
            var path = $"parameters/{i}";
            TomlRules.CheckKeys(p, path, findings, file, ParameterKeys.ToHashSet(StringComparer.Ordinal), ParameterRequired);
            var id = TomlRules.StringValue(p, "id", path, findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || !seen.Add(id)))
                findings.Error("duplicate-id", file, $"{path}/id", "Parameter id is invalid or duplicated.");
            var type = TomlRules.EnumValue(p, "type", path, findings, file, true, ParameterTypes);
            _ = TomlRules.StringValue(p, "meaning", path, findings, file, true);
            if (p.ContainsKey("guidance")) _ = TomlRules.StringValue(p, "guidance", path, findings, file, false);
            if (type is "integer" or "real")
            {
                var min = BoundsValue(p, "min", path, type, findings, file);
                var max = BoundsValue(p, "max", path, type, findings, file);
                var minOpen = p.ContainsKey("min_open") ? TomlRules.BoolValue(p, "min_open", path, findings, file, false) == true : false;
                var maxOpen = p.ContainsKey("max_open") ? TomlRules.BoolValue(p, "max_open", path, findings, file, false) == true : false;
                if (minOpen && !p.ContainsKey("min")) findings.Error("missing-field", file, $"{path}/min", "min_open requires min.");
                if (maxOpen && !p.ContainsKey("max")) findings.Error("missing-field", file, $"{path}/max", "max_open requires max.");
                if (min is not null && max is not null)
                {
                    var empty = min > max || (min == max && (minOpen || maxOpen));
                    if (empty) findings.Error("empty-interval", file, path, "Parameter bounds describe an empty interval.");
                }
                if (p.ContainsKey("default")) ValidateParameterDefault(p, type, min, max, minOpen, maxOpen, path, file, findings);
            }
            else
            {
                foreach (var key in new[] { "min", "max", "min_open", "max_open" })
                    if (p.ContainsKey(key)) findings.Error("forbidden-field", file, $"{path}/{key}", $"'{key}' is permitted only for numeric parameters.");
                if (type == "choice")
                {
                    var choices = TomlRules.LineArray(p, "choices", path, findings, file, true);
                    if (choices is not null && choices.Count < 2) findings.Error("invalid-length", file, $"{path}/choices", "A choice parameter requires at least two choices.");
                    if (p.ContainsKey("default") && choices is not null && p["default"] is string s && !choices.Contains(s)) findings.Error("invalid-value", file, $"{path}/default", "Default is not one of the declared choices.");
                }
                else if (p.ContainsKey("choices")) findings.Error("forbidden-field", file, $"{path}/choices", "choices is permitted only for choice parameters.");
                ValidateParameterDefault(p, type ?? "", null, null, false, false, path, file, findings);
            }
        }
    }

    private static double? BoundsValue(TomlTable p, string key, string path, string type, Findings findings, string file)
    {
        if (!p.TryGetValue(key, out var raw)) return null;
        if (type == "integer")
        {
            if (raw is not long l) { findings.Error("invalid-type", file, $"{path}/{key}", "An integer parameter bound must be an integer."); return null; }
            return l;
        }
        if (raw is long or int) return Convert.ToDouble(raw, System.Globalization.CultureInfo.InvariantCulture);
        if (raw is double d && double.IsFinite(d)) return d;
        findings.Error("invalid-type", file, $"{path}/{key}", "A real parameter bound must be a finite number.");
        return null;
    }

    private static void ValidateParameterDefault(TomlTable p, string type, double? min, double? max, bool minOpen, bool maxOpen, string path, string file, Findings findings)
    {
        if (!p.TryGetValue("default", out var raw)) return;
        switch (type)
        {
            case "integer" when raw is not long:
            case "real" when !(raw is long || (raw is double d && double.IsFinite(d))):
            case "boolean" when raw is not bool:
            case "choice" when raw is not string:
            case "string" when raw is not string || !TomlRules.IsText((string)raw):
                findings.Error("invalid-type", file, $"{path}/default", "Parameter default does not match the declared type.");
                return;
        }
        if (type is "integer" or "real")
        {
            var value = raw is double dd ? dd : Convert.ToDouble(raw, System.Globalization.CultureInfo.InvariantCulture);
            if (min is not null && (value < min || (minOpen && value == min))) findings.Error("out-of-range", file, $"{path}/default", "Default is below the permitted minimum.");
            if (max is not null && (value > max || (maxOpen && value == max))) findings.Error("out-of-range", file, $"{path}/default", "Default exceeds the permitted maximum.");
        }
    }

    private static void ValidateMethodAndInvariants(TomlTable root, string file, Findings findings, out HashSet<string> invariantIds, out HashSet<string> operationIds)
    {
        var method = TomlRules.TableValue(root, "method", "", findings, file, true);
        if (method is not null)
        {
            TomlRules.CheckKeys(method, "method", findings, file, MethodKeys.ToHashSet(StringComparer.Ordinal), MethodRequired);
            _ = TomlRules.StringValue(method, "state", "method", findings, file, true);
            _ = TomlRules.StringValue(method, "steps", "method", findings, file, true);
            _ = TomlRules.StringValue(method, "correctness", "method", findings, file, true);
            _ = TomlRules.TextArray(method, "pitfalls", "method", findings, file, true);
            if (method.ContainsKey("optimizations")) _ = TomlRules.TextArray(method, "optimizations", "method", findings, file, false);
            if (method.ContainsKey("implementation_notes")) _ = TomlRules.TextArray(method, "implementation_notes", "method", findings, file, false);
            if (method.ContainsKey("example")) _ = TomlRules.StringValue(method, "example", "method", findings, file, false);
        }

        var invariants = TomlRules.RecordArray(root, "invariants", "", findings, file, true) ?? new List<TomlTable>();
        invariantIds = new(StringComparer.Ordinal);
        for (var i = 0; i < invariants.Count; i++)
        {
            var item = invariants[i];
            var path = $"invariants/{i}";
            TomlRules.CheckKeys(item, path, findings, file, InvariantKeys.ToHashSet(StringComparer.Ordinal), InvariantKeys);
            var id = TomlRules.StringValue(item, "id", path, findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || !invariantIds.Add(id))) findings.Error("duplicate-id", file, $"{path}/id", "Invariant id is invalid or duplicated.");
            _ = TomlRules.StringValue(item, "statement", path, findings, file, true);
            _ = TomlRules.StringValue(item, "when", path, findings, file, true);
        }

        var operations = TomlRules.RecordArray(root, "operations", "", findings, file, true) ?? new List<TomlTable>();
        operationIds = new(StringComparer.Ordinal);
        for (var i = 0; i < operations.Count; i++)
        {
            var item = operations[i];
            var id = TomlRules.StringValue(item, "id", $"operations/{i}", findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || !operationIds.Add(id))) findings.Error("duplicate-id", file, $"operations/{i}/id", "Operation id is invalid or duplicated.");
        }
    }

    private static void ValidateOperations(TomlTable root, string file, Findings findings, HashSet<string> invariantIds, HashSet<string> operationIds)
    {
        _ = operationIds;
        var operations = TomlRules.RecordArray(root, "operations", "", findings, file, true) ?? new List<TomlTable>();
        var referenced = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < operations.Count; i++)
        {
            var item = operations[i];
            var path = $"operations/{i}";
            TomlRules.CheckKeys(item, path, findings, file, OperationKeys.ToHashSet(StringComparer.Ordinal), OperationRequired);
            _ = TomlRules.StringValue(item, "behavior", path, findings, file, true);
            var refs = TomlRules.IdArray(item, "invariants", path, findings, file, true) ?? new List<string>();
            foreach (var reference in refs)
            {
                if (!invariantIds.Contains(reference)) findings.Error("unresolved-reference", file, $"{path}/invariants", $"Unknown invariant '{reference}'.");
                else referenced.Add(reference);
            }
            if (item.ContainsKey("steps")) _ = TomlRules.StringValue(item, "steps", path, findings, file, false);
            if (item.ContainsKey("errors")) _ = TomlRules.TextArray(item, "errors", path, findings, file, false);
        }
        foreach (var id in invariantIds.Where(id => !referenced.Contains(id)))
            findings.Error("unreferenced-invariant", file, "invariants", $"Invariant '{id}' is not referenced by any operation.");
    }

    private static void ValidateComplexityAndCosts(TomlTable root, string file, Findings findings, HashSet<string> operationIds)
    {
        var complexity = TomlRules.TableValue(root, "complexity", "", findings, file, true);
        if (complexity is not null)
        {
            TomlRules.CheckKeys(complexity, "complexity", findings, file, ComplexityKeys.ToHashSet(StringComparer.Ordinal), ComplexityKeys);
            _ = TomlRules.LineArray(complexity, "symbols", "complexity", findings, file, true);
            _ = TomlRules.StringValue(complexity, "model", "complexity", findings, file, true);
            _ = TomlRules.StringValue(complexity, "space", "complexity", findings, file, true);
            _ = TomlRules.StringValue(complexity, "reason", "complexity", findings, file, true);
        }
        var costs = TomlRules.RecordArray(root, "costs", "", findings, file, true) ?? new List<TomlTable>();
        var costOps = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < costs.Count; i++)
        {
            var item = costs[i];
            var path = $"costs/{i}";
            TomlRules.CheckKeys(item, path, findings, file, CostKeys.ToHashSet(StringComparer.Ordinal), CostRequired);
            var op = TomlRules.StringValue(item, "operation", path, findings, file, true, line: true);
            if (op is not null && !operationIds.Contains(op)) findings.Error("unresolved-reference", file, $"{path}/operation", $"Unknown operation '{op}'.");
            if (op is not null && !costOps.Add(op)) findings.Error("duplicate-operation-cost", file, $"{path}/operation", $"Duplicate cost record for operation '{op}'.");
            _ = TomlRules.StringValue(item, "worst", path, findings, file, true, line: true);
            _ = TomlRules.StringValue(item, "typical", path, findings, file, true);
            if (item.ContainsKey("best")) _ = TomlRules.StringValue(item, "best", path, findings, file, false, line: true);
            foreach (var key in new[] { "expected", "amortized", "auxiliary", "io" })
                if (item.ContainsKey(key)) _ = TomlRules.StringValue(item, key, path, findings, file, false);
        }
        foreach (var op in operationIds.Where(op => !costOps.Contains(op)))
            findings.Error("missing-cost", file, "costs", $"Missing cost record for operation '{op}'.");
    }

    private static void ValidatePerformance(TomlTable root, string file, Findings findings, HashSet<string> operationIds, HashSet<string> sourceRefs)
    {
        var records = TomlRules.RecordArray(root, "performance", "", findings, file, true) ?? new List<TomlTable>();
        var scenarioBasis = new Dictionary<string, string>(StringComparer.Ordinal);
        var coveredOps = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < records.Count; i++)
        {
            var p = records[i];
            var path = $"performance/{i}";
            TomlRules.CheckKeys(p, path, findings, file, PerformanceKeys.ToHashSet(StringComparer.Ordinal), PerformanceRequired);
            var id = TomlRules.StringValue(p, "id", path, findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || !scenarioBasis.TryAdd(id, ""))) findings.Error("duplicate-id", file, $"{path}/id", "Scenario id is invalid or duplicated.");
            var op = TomlRules.StringValue(p, "operation", path, findings, file, true, line: true);
            if (op is not null)
            {
                if (!operationIds.Contains(op)) findings.Error("unresolved-reference", file, $"{path}/operation", $"Unknown operation '{op}'.");
                else coveredOps.Add(op);
            }
            var basis = TomlRules.EnumValue(p, "basis", path, findings, file, true, TomlRules.PerformanceBases);
            if (id is not null && basis is not null) scenarioBasis[id] = basis;
            foreach (var key in new[] { "workload", "environment", "expectation", "sensitivity", "comparison", "evidence", "limitations" })
                _ = TomlRules.StringValue(p, key, path, findings, file, true);
            _ = TomlRules.TextArray(p, "bottlenecks", path, findings, file, true);
            if (p.ContainsKey("sources"))
            {
                var refs = TomlRules.IdArray(p, "sources", path, findings, file, false) ?? new List<string>();
                foreach (var r in refs) sourceRefs.Add(r);
            }
            else if (basis == "published") findings.Error("missing-field", file, $"{path}/sources", "Published scenarios require at least one source reference.");
            if (p.ContainsKey("implementation")) _ = TomlRules.StringValue(p, "implementation", path, findings, file, false, line: true);
            if (p.ContainsKey("protocol")) _ = TomlRules.StringValue(p, "protocol", path, findings, file, false);
            if (p.ContainsKey("runs")) _ = TomlRules.IntValue(p, "runs", path, findings, file, false, 1, long.MaxValue);
            if (p.ContainsKey("date")) _ = TomlRules.DateValue(p, "date", path, findings, file, false, root.TryGetValue("spec", out var s) && s is TomlTable st && st.TryGetValue("updated", out var u) ? u as string : null);
            if (basis == "measured")
            {
                foreach (var key in new[] { "implementation", "protocol", "runs", "date" })
                    if (!p.ContainsKey(key)) findings.Error("missing-field", file, $"{path}/{key}", $"Measured scenarios require '{key}'.");
            }
            if (basis != "measured" && basis != "published")
            {
                foreach (var key in new[] { "runs", "date" })
                    if (p.ContainsKey(key)) findings.Error("forbidden-field", file, $"{path}/{key}", $"'{key}' is forbidden for basis '{basis}'.");
            }
        }
        foreach (var op in operationIds.Where(op => !coveredOps.Contains(op)))
            findings.Error("missing-performance", file, "performance", $"Missing practical assessment for operation '{op}'.");
    }

    private static void ValidateObservations(TomlTable root, string file, Findings findings)
    {
        var rootHas = root.ContainsKey("observations");
        var records = TomlRules.RecordArray(root, "observations", "", findings, file, false);
        var observationsByScenario = new Dictionary<string, int>(StringComparer.Ordinal);
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var i = 0;
        foreach (var o in records ?? new List<TomlTable>())
        {
            var path = $"observations/{i}";
            TomlRules.CheckKeys(o, path, findings, file, ObservationKeys.ToHashSet(StringComparer.Ordinal), ObservationRequired);
            var scenario = TomlRules.StringValue(o, "scenario", path, findings, file, true, line: true);
            var metric = TomlRules.EnumValue(o, "metric", path, findings, file, true, TomlRules.Metrics);
            var unit = TomlRules.EnumValue(o, "unit", path, findings, file, true, TomlRules.MetricUnits.Values.SelectMany(x => x).Distinct().ToArray());
            if (metric is not null && unit is not null && !TomlRules.MetricUnits[metric].Contains(unit))
                findings.Error("incompatible-unit", file, $"{path}/unit", $"Unit '{unit}' is not valid for metric '{metric}'.");
            var statistic = TomlRules.EnumValue(o, "statistic", path, findings, file, true, TomlRules.Statistics);
            if (statistic == "capacity" && metric is not ("memory" or "storage"))
                findings.Error("invalid-capacity", file, $"{path}/statistic", "Capacity is allowed only for memory or storage metrics.");
            _ = TomlRules.StringValue(o, "scope", path, findings, file, true);
            var hasValue = o.ContainsKey("value");
            var hasLow = o.ContainsKey("low");
            var hasHigh = o.ContainsKey("high");
            if (statistic == "range")
            {
                if (!hasLow || !hasHigh || hasValue) findings.Error("exclusive-fields", file, path, "Range observations require low and high and forbid value.");
                var low = NumberValue(o, "low", path, findings, file, false);
                var high = NumberValue(o, "high", path, findings, file, false);
                CheckMetricValue(metric, low, $"{path}/low", file, findings);
                CheckMetricValue(metric, high, $"{path}/high", file, findings);
                if (low is not null && high is not null && high < low) findings.Error("reversed-interval", file, path, "Observation high endpoint is below low.");
            }
            else
            {
                if (!hasValue || hasLow || hasHigh) findings.Error("exclusive-fields", file, path, "Scalar observations require value and forbid low and high.");
                else CheckMetricValue(metric, NumberValue(o, "value", path, findings, file, false), $"{path}/value", file, findings);
            }
            if (o.ContainsKey("samples"))
            {
                var samples = TomlRules.IntValue(o, "samples", path, findings, file, false, 1, long.MaxValue);
                if ((statistic is "median" or "p90" or "p95" or "p99") && samples is 1)
                    findings.Error("insufficient-samples", file, $"{path}/samples", "Median and percentile statistics require at least two samples.");
                if (statistic == "single" && samples is not null && samples != 1)
                    findings.Error("invalid-samples", file, $"{path}/samples", "Single observations may report only one sample.");
            }
            var tuple = string.Join("\u0000", scenario, metric, unit, statistic, o.TryGetValue("scope", out var sc) ? sc as string : "");
            if (!seen.Add(tuple)) findings.Error("duplicate-observation", file, path, "Duplicate observation tuple.");
            if (scenario is not null) observationsByScenario[scenario] = observationsByScenario.GetValueOrDefault(scenario) + 1;
            i++;
        }

        var performance = root.TryGetValue("performance", out var raw) && raw is TomlTableArray pta ? pta : new TomlTableArray();
        var pIndex = 0;
        foreach (var p in performance)
        {
            var id = p.TryGetValue("id", out var idRaw) ? idRaw as string : null;
            var basis = p.TryGetValue("basis", out var bRaw) ? bRaw as string : null;
            if (id is null) { pIndex++; continue; }
            var count = observationsByScenario.GetValueOrDefault(id);
            if (basis is "measured" or "published" && count == 0)
                findings.Error("missing-observation", file, $"performance/{pIndex}", $"A {basis} scenario requires at least one observation.");
            if (basis == "judgment" && count > 0)
                findings.Error("forbidden-observation", file, $"performance/{pIndex}", "Judgment scenarios cannot carry numeric observations.");
            pIndex++;
        }
        var known = performance.Select(p => p.TryGetValue("id", out var r) ? r as string : null).Where(x => x is not null).ToHashSet(StringComparer.Ordinal);
        var oIndex = 0;
        foreach (var o in records ?? new List<TomlTable>())
        {
            var scenario = o.TryGetValue("scenario", out var r) ? r as string : null;
            if (scenario is not null && !known.Contains(scenario)) findings.Error("unresolved-reference", file, $"observations/{oIndex}/scenario", $"Unknown scenario '{scenario}'.");
            oIndex++;
        }
        if (!rootHas && performance.Any(p => p.TryGetValue("basis", out var b) && (b as string) is "measured" or "published"))
            findings.Error("missing-observation", file, "observations", "Measured or published scenarios require observations.");
    }

    private static double? NumberValue(TomlTable table, string key, string path, Findings findings, string file, bool required)
    {
        if (!table.TryGetValue(key, out var raw))
        {
            if (required) findings.Error("missing-field", file, $"{path}/{key}", $"Missing required field '{key}'.");
            return null;
        }
        if (raw is long or int) return Convert.ToDouble(raw, System.Globalization.CultureInfo.InvariantCulture);
        if (raw is double d && double.IsFinite(d)) return d;
        findings.Error("invalid-type", file, $"{path}/{key}", $"'{key}' must be a finite number (boolean values are not numbers).");
        return null;
    }

    private static void CheckMetricValue(string? metric, double? value, string path, string file, Findings findings)
    {
        if (metric is null || value is null) return;
        if (value < 0) findings.Error("negative-observation", file, path, "Observation values must be nonnegative.");
        if (metric == "speedup" && value <= 0) findings.Error("invalid-speedup", file, path, "Speedup must be positive.");
        if (metric == "error-rate" && value > 1) findings.Error("invalid-error-rate", file, path, "Error fractions must lie in [0,1].");
    }

    private static void ValidateChecksAndCases(TomlTable root, string file, Findings findings, HashSet<string> operationIds, HashSet<string> invariantIds, HashSet<string> properties, List<string> execution)
    {
        var cases = TomlRules.RecordArray(root, "cases", "", findings, file, false) ?? new List<TomlTable>();
        var caseOps = new Dictionary<string, string>(StringComparer.Ordinal);
        for (var i = 0; i < cases.Count; i++)
        {
            var c = cases[i];
            var path = $"cases/{i}";
            TomlRules.CheckKeys(c, path, findings, file, CaseKeys.ToHashSet(StringComparer.Ordinal), CaseRequired);
            var id = TomlRules.StringValue(c, "id", path, findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || caseOps.ContainsKey(id))) findings.Error("duplicate-id", file, $"{path}/id", "Case id is invalid or duplicated.");
            var op = TomlRules.StringValue(c, "operation", path, findings, file, true, line: true);
            if (op is not null)
            {
                if (!operationIds.Contains(op)) findings.Error("unresolved-reference", file, $"{path}/operation", $"Unknown operation '{op}'.");
                if (id is not null) caseOps[id] = op;
            }
            ValidateJsonText(c, "input", path, file, findings, true);
            var hasExpected = c.ContainsKey("expected");
            var hasError = c.ContainsKey("error");
            if (hasExpected == hasError) findings.Error("exclusive-fields", file, path, "A case requires exactly one of expected or error.");
            if (hasExpected) ValidateJsonText(c, "expected", path, file, findings, false);
            if (hasError)
            {
                var err = TomlRules.StringValue(c, "error", path, findings, file, false, line: true);
                if (err is not null && !TomlRules.IsId(err)) findings.Error("invalid-id", file, $"{path}/error", "Case error must be a portable ID.");
            }
            if (c.ContainsKey("note")) _ = TomlRules.StringValue(c, "note", path, findings, file, false);
        }

        var checks = TomlRules.RecordArray(root, "checks", "", findings, file, true) ?? new List<TomlTable>();
        var seenChecks = new HashSet<string>(StringComparer.Ordinal);
        var opsWithBehavioralCheck = new HashSet<string>(StringComparer.Ordinal);
        var kinds = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < checks.Count; i++)
        {
            var c = checks[i];
            var path = $"checks/{i}";
            TomlRules.CheckKeys(c, path, findings, file, CheckKeys.ToHashSet(StringComparer.Ordinal), CheckRequired);
            var id = TomlRules.StringValue(c, "id", path, findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || !seenChecks.Add(id))) findings.Error("duplicate-id", file, $"{path}/id", "Check id is invalid or duplicated.");
            var opRefs = TomlRules.IdArray(c, "operations", path, findings, file, true) ?? new List<string>();
            foreach (var op in opRefs)
            {
                if (!operationIds.Contains(op)) findings.Error("unresolved-reference", file, $"{path}/operations", $"Unknown operation '{op}'.");
            }
            var kind = TomlRules.EnumValue(c, "kind", path, findings, file, true, TomlRules.CheckKinds);
            if (kind is not null) kinds.Add(kind);
            if (kind is not null and not ("review" or "benchmark"))
                foreach (var op in opRefs.Where(operationIds.Contains)) opsWithBehavioralCheck.Add(op);
            _ = TomlRules.StringValue(c, "procedure", path, findings, file, true);
            _ = TomlRules.StringValue(c, "acceptance", path, findings, file, true);
            if (c.ContainsKey("invariants"))
            {
                foreach (var inv in TomlRules.IdArray(c, "invariants", path, findings, file, false) ?? new List<string>())
                    if (!invariantIds.Contains(inv)) findings.Error("unresolved-reference", file, $"{path}/invariants", $"Unknown invariant '{inv}'.");
            }
            if (c.ContainsKey("seed")) _ = TomlRules.IntValue(c, "seed", path, findings, file, false, 0, long.MaxValue);
            if (kind == "example")
            {
                var caseRefs = TomlRules.IdArray(c, "cases", path, findings, file, true) ?? new List<string>();
                foreach (var cr in caseRefs)
                {
                    if (!caseOps.TryGetValue(cr, out var caseOp)) findings.Error("unresolved-reference", file, $"{path}/cases", $"Unknown case '{cr}'.");
                    else if (!opRefs.Contains(caseOp)) findings.Error("case-operation-mismatch", file, $"{path}/cases", $"Case '{cr}' concerns an operation not listed by this check.");
                }
            }
            else if (c.ContainsKey("cases")) _ = TomlRules.IdArray(c, "cases", path, findings, file, false);
        }
        foreach (var op in operationIds.Where(op => !opsWithBehavioralCheck.Contains(op)))
            findings.Error("missing-behavioral-check", file, "checks", $"Operation '{op}' needs at least one check other than review or benchmark.");
        if (properties.Contains("randomized") && !kinds.Contains("statistical"))
            findings.Error("missing-statistical-check", file, "checks", "Randomized methods require a statistical check.");
        if (properties.Contains("approximate") && !kinds.Contains("statistical") && !kinds.Contains("numerical"))
            findings.Error("missing-approximation-check", file, "checks", "Approximate methods require a statistical or numerical check.");
        if (execution.Any(e => e is "concurrent" or "distributed") && !kinds.Contains("concurrency"))
            findings.Error("missing-concurrency-check", file, "checks", "Concurrent or distributed methods require a concurrency check.");
    }

    private static void ValidateJsonText(TomlTable table, string key, string path, string file, Findings findings, bool isInput)
    {
        var text = TomlRules.StringValue(table, key, path, findings, file, true);
        if (text is null) return;
        try
        {
            using var doc = JsonDocument.Parse(text);
            ValidateJsonElement(doc.RootElement, $"{path}/{key}", file, findings, isInput);
        }
        catch (JsonException ex)
        {
            findings.Error("invalid-fixture-json", file, $"{path}/{key}", ex.Message);
        }
    }

    private static void ValidateJsonElement(JsonElement element, string path, string file, Findings findings, bool isInput)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                var names = new HashSet<string>(StringComparer.Ordinal);
                foreach (var property in element.EnumerateObject())
                {
                    if (!names.Add(property.Name)) findings.Error("duplicate-json-key", file, path, $"Duplicate JSON object key '{property.Name}'.");
                    ValidateJsonElement(property.Value, path, file, findings, isInput);
                }
                break;
            case JsonValueKind.Array:
                foreach (var item in element.EnumerateArray()) ValidateJsonElement(item, path, file, findings, isInput);
                break;
            case JsonValueKind.Number:
                var raw = element.GetRawText();
                if (raw.Contains('.') || raw.Contains('e') || raw.Contains('E'))
                {
                    if (!element.TryGetDouble(out var d) || !double.IsFinite(d)) findings.Error("invalid-fixture-number", file, path, "Fixture number must convert to finite binary64.");
                }
                else if (!element.TryGetInt64(out var l) || Math.Abs(l) > 9007199254740991L)
                    findings.Error("invalid-fixture-integer", file, path, "Fixture integer token exceeds the safe JSON integer range.");
                break;
        }
    }

    private static void ValidateSources(TomlTable root, string file, Findings findings, HashSet<string> referenced)
    {
        var records = TomlRules.RecordArray(root, "sources", "", findings, file, false) ?? new List<TomlTable>();
        var ids = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < records.Count; i++)
        {
            var s = records[i];
            var path = $"sources/{i}";
            TomlRules.CheckKeys(s, path, findings, file, SourceKeys.ToHashSet(StringComparer.Ordinal), SourceRequired);
            var id = TomlRules.StringValue(s, "id", path, findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || !ids.Add(id))) findings.Error("duplicate-id", file, $"{path}/id", "Source id is invalid or duplicated.");
            _ = TomlRules.EnumValue(s, "kind", path, findings, file, true, TomlRules.SourceKinds);
            _ = TomlRules.StringValue(s, "title", path, findings, file, true, line: true);
            _ = TomlRules.StringValue(s, "locator", path, findings, file, true, line: true);
            if (s.ContainsKey("authors")) _ = TomlRules.LineArray(s, "authors", path, findings, file, false);
            if (s.ContainsKey("year")) _ = TomlRules.IntValue(s, "year", path, findings, file, false, 1, 9999);
            if (s.ContainsKey("note")) _ = TomlRules.StringValue(s, "note", path, findings, file, false);
        }
        foreach (var reference in referenced.Where(r => !ids.Contains(r)))
            findings.Error("unresolved-reference", file, "sources", $"Unknown source reference '{reference}'.");
    }

    private static void ValidateReviews(TomlTable root, string file, Findings findings, SpecIdentity identity, HashSet<string> properties, List<string> execution)
    {
        _ = properties; _ = execution;
        var records = TomlRules.RecordArray(root, "reviews", "", findings, file, false);
        var ids = new HashSet<string>(StringComparer.Ordinal);
        var passingEditorialIndependent = 0;
        var passingReproductions = new List<(string Reviewer, string Implementation, bool Independent, HashSet<string> Checks)>();
        var anyFailed = false;
        for (var i = 0; i < (records?.Count ?? 0); i++)
        {
            var r = records![i];
            var path = $"reviews/{i}";
            TomlRules.CheckKeys(r, path, findings, file, ReviewKeys.ToHashSet(StringComparer.Ordinal), ReviewRequired);
            var id = TomlRules.StringValue(r, "id", path, findings, file, true, line: true);
            if (id is not null && (!TomlRules.IsId(id) || !ids.Add(id))) findings.Error("duplicate-id", file, $"{path}/id", "Review id is invalid or duplicated.");
            var kind = TomlRules.EnumValue(r, "kind", path, findings, file, true, ReviewKinds);
            var reviewer = TomlRules.StringValue(r, "reviewer", path, findings, file, true, line: true);
            _ = TomlRules.DateValue(r, "date", path, findings, file, true, identity.Updated);
            var result = TomlRules.EnumValue(r, "result", path, findings, file, true, ReviewResults);
            _ = TomlRules.StringValue(r, "report", path, findings, file, true);
            var independent = TomlRules.BoolValue(r, "independent", path, findings, file, true) == true;
            if (independent && reviewer is not null)
            {
                var authors = root.TryGetValue("spec", out var specRaw) && specRaw is TomlTable st && st.TryGetValue("authors", out var aRaw) && aRaw is TomlArray arr
                    ? arr.OfType<string>().ToHashSet(StringComparer.Ordinal) : new HashSet<string>();
                if (authors.Contains(reviewer)) findings.Error("not-independent", file, $"{path}/reviewer", "An independent reviewer must not be listed as an author.");
            }
            if (result == "fail") anyFailed = true;
            if (kind == "reproduction")
            {
                var implementation = TomlRules.StringValue(r, "implementation", path, findings, file, true, line: true);
                _ = TomlRules.StringValue(r, "language", path, findings, file, true, line: true);
                var checkRefs = TomlRules.IdArray(r, "checks", path, findings, file, true) ?? new List<string>();
                if (result == "pass" && reviewer is not null && implementation is not null)
                    passingReproductions.Add((reviewer, implementation, independent, checkRefs.ToHashSet(StringComparer.Ordinal)));
            }
            else
            {
                foreach (var key in new[] { "implementation", "language", "checks" })
                    if (r.ContainsKey(key)) findings.Error("forbidden-field", file, $"{path}/{key}", $"'{key}' is permitted only for reproduction reviews.");
                if (kind == "editorial" && result == "pass" && independent) passingEditorialIndependent++;
            }
        }
        if (identity.Status is "reviewed" or "reproduced")
        {
            if (passingEditorialIndependent == 0) findings.Error("missing-review", file, "reviews", "Reviewed and reproduced releases require a passing independent editorial review.");
            if (anyFailed) findings.Error("failed-review", file, "reviews", "A released status cannot carry a failed review for the current release.");
            if (identity.Status == "reproduced")
            {
                var allChecks = root.TryGetValue("checks", out var cRaw) && cRaw is TomlTableArray cta
                    ? cta.Select(c => c.TryGetValue("id", out var idRaw) ? idRaw as string : null).Where(x => x is not null).Select(x => x!).ToHashSet(StringComparer.Ordinal)
                    : new HashSet<string>();
                var complete = passingReproductions.Where(p => allChecks.IsSubsetOf(p.Checks)).ToList();
                var distinctImplementations = complete.Select(p => p.Implementation).Distinct(StringComparer.Ordinal).Count();
                if (distinctImplementations < 2 || !complete.Any(p => p.Independent))
                    findings.Error("missing-reproduction", file, "reviews", "Reproduced status requires two passing reproduction records with distinct implementations covering every check, at least one independent.");
            }
        }
    }
}
