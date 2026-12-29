// Validates editorial catalog records and resolves recommendations, previews and effective notices.
// Not responsible for validating release TOML or protecting published bytes.
// Called after all release files have been parsed and before a snapshot is exported.
using System.Text.Json;
using Tomlyn.Model;

namespace AlgSpec.Validator;

public sealed record CatalogNotice(
    string Version,
    string Severity,
    string Date,
    string Reason,
    string? ReplacementId,
    string? ReplacementVersion);

public sealed record CatalogDecision(
    string Id,
    string? RecommendedVersion,
    string? PreviewVersion,
    IReadOnlyList<CatalogNotice> Notices,
    string SourcePath);

public static class CatalogValidator
{
    public static Dictionary<string, CatalogDecision> Validate(
        string collectionRoot,
        IReadOnlyDictionary<string, ParsedRelease> releases,
        Findings findings,
        bool forPublication)
    {
        var decisions = new Dictionary<string, CatalogDecision>(StringComparer.Ordinal);
        var catalogDir = Path.Combine(collectionRoot, "catalog");
        if (!Directory.Exists(catalogDir))
        {
            foreach (var id in releases.Values.Select(r => r.Identity.Id).Distinct(StringComparer.Ordinal))
                ReportMissing(id, findings, forPublication);
            return decisions;
        }

        foreach (var file in Directory.EnumerateFiles(catalogDir, "*.json").OrderBy(f => f, StringComparer.Ordinal))
        {
            var relative = Path.GetRelativePath(collectionRoot, file).Replace('\\', '/');
            CatalogDecision? decision;
            try
            {
                using var doc = JsonDocument.Parse(File.ReadAllBytes(file));
                decision = ParseRecord(doc.RootElement, Path.GetFileNameWithoutExtension(file), relative, releases, findings, forPublication);
            }
            catch (JsonException ex)
            {
                findings.Error("catalog-json", relative, "", ex.Message);
                continue;
            }
            if (decision is null) continue;
            if (!decisions.TryAdd(decision.Id, decision))
                findings.Error("duplicate-catalog", relative, "id", $"Duplicate catalog record for '{decision.Id}'.");
        }

        foreach (var id in releases.Values.Select(r => r.Identity.Id).Distinct(StringComparer.Ordinal))
            if (!decisions.ContainsKey(id)) ReportMissing(id, findings, forPublication);

        ValidateRelationTargets(releases, findings);
        ValidateSupersessionCycles(releases, findings);
        ValidateReplacementTargets(releases, decisions, findings);
        return decisions;
    }

    private static void ValidateReplacementTargets(IReadOnlyDictionary<string, ParsedRelease> releases, IReadOnlyDictionary<string, CatalogDecision> decisions, Findings findings)
    {
        foreach (var decision in decisions.Values)
        {
            foreach (var notice in decision.Notices)
            {
                if (notice.ReplacementId is null) continue;
                var exists = notice.ReplacementVersion is null
                    ? releases.Values.Any(r => r.Identity.Id == notice.ReplacementId)
                    : releases.ContainsKey(notice.ReplacementId + "@" + notice.ReplacementVersion);
                if (!exists)
                    findings.Error("catalog-replacement-missing", decision.SourcePath, "notices/replacement", $"Replacement target '{notice.ReplacementId}{(notice.ReplacementVersion is null ? "" : "@" + notice.ReplacementVersion)}' does not exist.");
            }
        }
    }

    public static string EffectiveStatus(ParsedRelease release, IReadOnlyDictionary<string, CatalogDecision> decisions)
    {
        if (decisions.TryGetValue(release.Identity.Id, out var decision) &&
            decision.Notices.Any(n => n.Version == release.Identity.Version && n.Severity == "withdrawn"))
            return "withdrawn";
        return release.Identity.Status;
    }

    public static IReadOnlyList<CatalogNotice> NoticesFor(ParsedRelease release, IReadOnlyDictionary<string, CatalogDecision> decisions)
    {
        if (!decisions.TryGetValue(release.Identity.Id, out var decision)) return Array.Empty<CatalogNotice>();
        return decision.Notices.Where(n => n.Version == release.Identity.Version).ToList();
    }

    private static void ReportMissing(string id, Findings findings, bool forPublication)
    {
        if (forPublication) findings.Publication("missing-catalog-record", "catalog", id, $"Catalog record for '{id}' is required for publication.");
        else findings.Warning("missing-catalog-record", "catalog", id, $"No catalog record for '{id}'; no recommendation can be resolved.");
    }

    private static CatalogDecision? ParseRecord(JsonElement root, string fileName, string relative, IReadOnlyDictionary<string, ParsedRelease> releases, Findings findings, bool forPublication)
    {
        if (root.ValueKind != JsonValueKind.Object)
        {
            findings.Error("catalog-shape", relative, "", "Catalog record must be a JSON object.");
            return null;
        }
        var allowed = new HashSet<string>(StringComparer.Ordinal) { "id", "recommended_version", "preview_version", "notices" };
        foreach (var property in root.EnumerateObject())
            if (!allowed.Contains(property.Name))
                findings.Error("catalog-unknown-key", relative, property.Name, $"Unknown catalog key '{property.Name}'.");
        if (!root.TryGetProperty("id", out var idRaw) || idRaw.ValueKind != JsonValueKind.String)
        {
            findings.Error("catalog-id", relative, "id", "Catalog record requires a string id.");
            return null;
        }
        var id = idRaw.GetString()!;
        if (!TomlRules.IsId(id))
            findings.Error("catalog-id", relative, "id", "Catalog id is not a valid AlgSpec ID.", actual: id);
        if (!string.Equals(fileName, id, StringComparison.Ordinal))
            findings.Error("catalog-filename", relative, "id", "Catalog filename must equal the ID.", id, fileName);
        var available = releases.Values
            .Where(r => r.Identity.Id == id)
            .ToDictionary(r => r.Identity.Version, r => r, StringComparer.Ordinal);

        var recommended = ReadOptionalVersion(root, "recommended_version", relative, findings);
        var preview = ReadOptionalVersion(root, "preview_version", relative, findings);
        var notices = ReadNotices(root, relative, available, findings);

        foreach (var key in new[] { "recommended_version", "preview_version", "notices" })
            if (!root.TryGetProperty(key, out _))
                findings.Error("catalog-missing-field", relative, key, $"Catalog record requires '{key}'.");

        if (recommended is not null)
        {
            if (!available.TryGetValue(recommended, out var release))
                findings.Error("catalog-missing-release", relative, "recommended_version", $"Recommended version '{recommended}' does not exist for '{id}'.");
            else
            {
                var withdrawn = notices.Any(n => n.Version == recommended && n.Severity == "withdrawn");
                if (withdrawn)
                    findings.Publication("ineligible-recommendation", relative, "recommended_version", "A release with a withdrawal notice cannot be recommended.");
                if (release.Identity.Status is not ("reviewed" or "reproduced"))
                    findings.Publication("ineligible-recommendation", relative, "recommended_version", "Only reviewed or reproduced releases are eligible for recommendation.", actual: release.Identity.Status);
            }
        }
        if (preview is not null)
        {
            if (!available.ContainsKey(preview))
                findings.Error("catalog-missing-release", relative, "preview_version", $"Preview version '{preview}' does not exist for '{id}'.");
            else if (notices.Any(n => n.Version == preview && n.Severity == "withdrawn"))
                findings.Publication("ineligible-preview", relative, "preview_version", "A withdrawn release cannot be displayed as a draft preview.");
        }
        return new CatalogDecision(id, recommended, preview, notices, relative);
    }

    private static string? ReadOptionalVersion(JsonElement root, string key, string relative, Findings findings)
    {
        if (!root.TryGetProperty(key, out var raw) || raw.ValueKind == JsonValueKind.Null) return null;
        if (raw.ValueKind != JsonValueKind.String)
        {
            findings.Error("catalog-type", relative, key, $"'{key}' must be a version string or null.");
            return null;
        }
        var value = raw.GetString();
        if (value is null || !TomlRules.IsVersion(value))
        {
            findings.Error("catalog-version", relative, key, $"'{key}' must be a valid version.", actual: value);
            return null;
        }
        return value;
    }

    private static List<CatalogNotice> ReadNotices(JsonElement root, string relative, IReadOnlyDictionary<string, ParsedRelease> available, Findings findings)
    {
        var result = new List<CatalogNotice>();
        if (!root.TryGetProperty("notices", out var raw)) return result;
        if (raw.ValueKind != JsonValueKind.Array)
        {
            findings.Error("catalog-type", relative, "notices", "notices must be an array.");
            return result;
        }
        var index = 0;
        foreach (var item in raw.EnumerateArray())
        {
            var path = $"notices/{index}";
            if (item.ValueKind != JsonValueKind.Object)
            {
                findings.Error("catalog-type", relative, path, "Each notice must be an object.");
                index++;
                continue;
            }
            ReadNotice(item, path, relative, available, findings, result);
            index++;
        }
        return result;
    }

    private static void ReadNotice(JsonElement item, string path, string relative, IReadOnlyDictionary<string, ParsedRelease> available, Findings findings, List<CatalogNotice> result)
    {
        var allowed = new HashSet<string>(StringComparer.Ordinal) { "version", "severity", "date", "reason", "replacement" };
        foreach (var p in item.EnumerateObject())
            if (!allowed.Contains(p.Name))
                findings.Error("catalog-unknown-key", relative, $"{path}/{p.Name}", $"Unknown notice key '{p.Name}'.");
        var version = StringProperty(item, "version", path, relative, findings);
        var severity = StringProperty(item, "severity", path, relative, findings);
        var date = StringProperty(item, "date", path, relative, findings);
        var reason = StringProperty(item, "reason", path, relative, findings);
        if (version is not null && !available.ContainsKey(version))
            findings.Error("catalog-missing-release", relative, $"{path}/version", $"Notice target version '{version}' does not exist.");
        if (severity is not null && severity is not ("advisory" or "withdrawn"))
            findings.Error("catalog-severity", relative, $"{path}/severity", "Notice severity must be 'advisory' or 'withdrawn'.");
        if (date is not null && !TomlRules.IsDate(date))
            findings.Error("catalog-date", relative, $"{path}/date", "Notice date must be a valid quoted Gregorian date.");
        if (reason is not null && !TomlRules.IsText(reason))
            findings.Error("catalog-reason", relative, $"{path}/reason", "Notice reason must be nonempty text.");
        string? replacementId = null;
        string? replacementVersion = null;
        if (item.TryGetProperty("replacement", out var replacement) && replacement.ValueKind != JsonValueKind.Null)
        {
            if (replacement.ValueKind != JsonValueKind.Object)
                findings.Error("catalog-type", relative, $"{path}/replacement", "replacement must be an object.");
            else
            {
                foreach (var p in replacement.EnumerateObject())
                    if (p.Name is not ("id" or "version"))
                        findings.Error("catalog-unknown-key", relative, $"{path}/replacement/{p.Name}", $"Unknown replacement key '{p.Name}'.");
                replacementId = StringProperty(replacement, "id", $"{path}/replacement", relative, findings, optional: true);
                replacementVersion = StringProperty(replacement, "version", $"{path}/replacement", relative, findings, optional: true);
                if (replacementId is not null && !TomlRules.IsId(replacementId))
                    findings.Error("catalog-id", relative, $"{path}/replacement/id", "Replacement id is invalid.");
                if (replacementVersion is not null && !TomlRules.IsVersion(replacementVersion))
                    findings.Error("catalog-version", relative, $"{path}/replacement/version", "Replacement version is invalid.");
                if (replacementVersion is not null && replacementId is null)
                    findings.Error("catalog-replacement", relative, $"{path}/replacement/version", "A replacement version requires a replacement id.");
            }
        }
        if (version is not null && severity is not null && date is not null && reason is not null)
            result.Add(new CatalogNotice(version, severity, date, reason, replacementId, replacementVersion));
    }

    private static string? StringProperty(JsonElement item, string key, string path, string relative, Findings findings, bool optional = false)
    {
        if (!item.TryGetProperty(key, out var raw))
        {
            if (!optional) findings.Error("catalog-missing-field", relative, $"{path}/{key}", $"Notice requires '{key}'.");
            return null;
        }
        if (raw.ValueKind != JsonValueKind.String)
        {
            findings.Error("catalog-type", relative, $"{path}/{key}", $"'{key}' must be a string.");
            return null;
        }
        return raw.GetString();
    }

    private static void ValidateRelationTargets(IReadOnlyDictionary<string, ParsedRelease> releases, Findings findings)
    {
        var ids = releases.Values.Select(r => r.Identity.Id).ToHashSet(StringComparer.Ordinal);
        var versions = releases.Values.Select(r => r.Identity.Id + "@" + r.Identity.Version).ToHashSet(StringComparer.Ordinal);
        foreach (var release in releases.Values)
        {
            if (!release.Raw.TryGetValue("relations", out var raw) || raw is not TomlTableArray relations) continue;
            var index = 0;
            foreach (var relation in relations)
            {
                if (!relation.TryGetValue("entry", out var e) || e is not string entry) { index++; continue; }
                if (!ids.Contains(entry))
                    findings.Publication("unresolved-relation-entry", release.SourcePath, $"relations/{index}/entry", $"Catalog relation target '{entry}' does not exist.");
                else if (relation.TryGetValue("version", out var v) && v is string version && !versions.Contains(entry + "@" + version))
                    findings.Publication("unresolved-relation-version", release.SourcePath, $"relations/{index}/version", $"Catalog relation release '{entry}@{version}' does not exist.");
                index++;
            }
        }
    }

    private static void ValidateSupersessionCycles(IReadOnlyDictionary<string, ParsedRelease> releases, Findings findings)
    {
        var edges = new Dictionary<string, HashSet<string>>(StringComparer.Ordinal);
        foreach (var release in releases.Values)
        {
            var id = release.Identity.Id;
            if (!edges.ContainsKey(id)) edges[id] = new HashSet<string>(StringComparer.Ordinal);
            if (!release.Raw.TryGetValue("relations", out var raw) || raw is not TomlTableArray relations) continue;
            foreach (var relation in relations)
            {
                if (relation.TryGetValue("kind", out var k) && k is string kind && kind == "superseded-by" &&
                    relation.TryGetValue("entry", out var e) && e is string entry)
                    edges[id].Add(entry);
            }
        }
        var visiting = new HashSet<string>(StringComparer.Ordinal);
        var visited = new HashSet<string>(StringComparer.Ordinal);
        foreach (var id in edges.Keys)
        {
            if (HasCycle(id, edges, visiting, visited))
            {
                findings.Publication("supersession-cycle", "catalog", id, "Supersession relations form a cycle.");
                return;
            }
        }
    }

    private static bool HasCycle(string id, Dictionary<string, HashSet<string>> edges, HashSet<string> visiting, HashSet<string> visited)
    {
        if (visiting.Contains(id)) return true;
        if (!visited.Add(id)) return false;
        visiting.Add(id);
        if (edges.TryGetValue(id, out var next))
            foreach (var target in next)
                if (HasCycle(target, edges, visiting, visited)) return true;
        visiting.Remove(id);
        return false;
    }
}
