// Converts validated releases, catalog decisions and resolved routes into the website snapshot.
// Not responsible for validation, inventory policy or HTML rendering.
// Invoked by the CLI after every validation and inventory check has passed.
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using Tomlyn;
using Tomlyn.Model;

namespace AlgSpec.Validator;

public static class SnapshotExporter
{
    public const int SchemaVersion = 1;

    public static JsonObject Build(
        IReadOnlyDictionary<string, ParsedRelease> releases,
        IReadOnlyDictionary<string, CatalogDecision> decisions,
        string specsCommit)
    {
        var releaseNodes = new JsonArray();
        foreach (var release in releases.Values
                     .OrderBy(r => r.Identity.Id, StringComparer.Ordinal)
                     .ThenByDescending(r => r.Identity.Version, VersionComparer.Instance))
        {
            var integerPointers = new List<string>();
            var document = ToJson(release.Raw, "", integerPointers);
            var effective = CatalogValidator.EffectiveStatus(release, decisions);
            var notices = CatalogValidator.NoticesFor(release, decisions);
            releaseNodes.Add(new JsonObject
            {
                ["id"] = release.Identity.Id,
                ["version"] = release.Identity.Version,
                ["format"] = release.Identity.Format,
                ["title"] = release.Identity.Title,
                ["status"] = release.Identity.Status,
                ["effectiveStatus"] = effective,
                ["updated"] = release.Identity.Updated,
                ["license"] = release.Identity.License,
                ["canonicalUrl"] = release.Identity.CanonicalUrl,
                ["formatUrl"] = release.Identity.FormatUrl,
                ["sourcePath"] = release.SourcePath,
                ["fileName"] = release.Identity.FileName,
                ["tomlPath"] = Inventory.PublicPath(release.Identity.Id, release.Identity.Version),
                ["currentPagePath"] = $"/specs/{release.Identity.Id}/",
                ["releasePagePath"] = $"/specs/{release.Identity.Id}/{release.Identity.Version}/",
                ["bytes"] = release.Bytes,
                ["sha256"] = release.Sha256,
                ["notices"] = NoticesNode(notices),
                ["integerPointers"] = PointerNode(integerPointers),
                ["document"] = document,
            });
        }

        var catalogNodes = new JsonArray();
        foreach (var decision in decisions.Values.OrderBy(d => d.Id, StringComparer.Ordinal))
        {
            var idReleases = releases.Values.Where(r => r.Identity.Id == decision.Id).ToList();
            var selected = decision.RecommendedVersion ?? decision.PreviewVersion;
            var recommendation = decision.RecommendedVersion is not null ? "recommended" : decision.PreviewVersion is not null ? "preview" : "none";
            var aliasTarget = decision.RecommendedVersion is null ? null : Inventory.PublicPath(decision.Id, decision.RecommendedVersion);
            var keys = new JsonArray();
            foreach (var r in idReleases.OrderByDescending(r => r.Identity.Version, VersionComparer.Instance))
                keys.Add(r.Identity.Version);
            catalogNodes.Add(new JsonObject
            {
                ["id"] = decision.Id,
                ["recommendedVersion"] = decision.RecommendedVersion,
                ["previewVersion"] = decision.PreviewVersion,
                ["selectedVersion"] = selected,
                ["recommendation"] = recommendation,
                ["aliasPath"] = $"/specs/{decision.Id}.toml",
                ["aliasTarget"] = aliasTarget,
                ["releaseVersions"] = keys,
                ["notices"] = NoticesNode(decision.Notices),
                ["sourcePath"] = decision.SourcePath,
            });
        }

        return new JsonObject
        {
            ["schemaVersion"] = SchemaVersion,
            ["apiVersion"] = "v1",
            ["specsRepository"] = "algspec/specs",
            ["websiteRepository"] = "algspec/website",
            ["specsCommit"] = specsCommit,
            ["validatorVersion"] = "1.0.0",
            ["format"] = new JsonObject
            {
                ["edition"] = "1.1",
                ["url"] = "https://algspec.org/formats/1.1/",
            },
            ["releases"] = releaseNodes,
            ["catalog"] = catalogNodes,
        };
    }

    public static void Write(string directory, JsonObject snapshot)
    {
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, "snapshot.json");
        File.WriteAllText(path, snapshot.ToJsonString(new JsonSerializerOptions { WriteIndented = true }) + "\n");
    }

    private static JsonArray NoticesNode(IEnumerable<CatalogNotice> notices)
    {
        var result = new JsonArray();
        foreach (var notice in notices)
        {
            var node = new JsonObject
            {
                ["version"] = notice.Version,
                ["severity"] = notice.Severity,
                ["date"] = notice.Date,
                ["reason"] = notice.Reason,
            };
            if (notice.ReplacementId is not null || notice.ReplacementVersion is not null)
            {
                var replacement = new JsonObject();
                if (notice.ReplacementId is not null) replacement["id"] = notice.ReplacementId;
                if (notice.ReplacementVersion is not null) replacement["version"] = notice.ReplacementVersion;
                node["replacement"] = replacement;
            }
            result.Add(node);
        }
        return result;
    }

    private static JsonArray PointerNode(IEnumerable<string> pointers)
    {
        var result = new JsonArray();
        foreach (var pointer in pointers) result.Add(pointer);
        return result;
    }

    private static JsonNode? ToJson(object? value, string pointer, List<string> integerPointers)
    {
        switch (value)
        {
            case null:
                return null;
            case string text:
                return JsonValue.Create(text);
            case bool flag:
                return JsonValue.Create(flag);
            case long number:
                integerPointers.Add(pointer);
                return JsonValue.Create(number.ToString(CultureInfo.InvariantCulture));
            case int number:
                integerPointers.Add(pointer);
                return JsonValue.Create(number.ToString(CultureInfo.InvariantCulture));
            case double number when double.IsFinite(number):
                return JsonValue.Create(number);
            case float number when float.IsFinite(number):
                return JsonValue.Create(number);
            case TomlTable table:
            {
                var result = new JsonObject();
                foreach (var (key, item) in table)
                    result[Escape(key)] = ToJson(item, pointer + "/" + Escape(key), integerPointers);
                return result;
            }
            case TomlTableArray tables:
            {
                var result = new JsonArray();
                for (var i = 0; i < tables.Count; i++)
                    result.Add(ToJson(tables[i], pointer + "/" + i.ToString(CultureInfo.InvariantCulture), integerPointers));
                return result;
            }
            case TomlArray array:
            {
                var result = new JsonArray();
                for (var i = 0; i < array.Count; i++)
                    result.Add(ToJson(array[i], pointer + "/" + i.ToString(CultureInfo.InvariantCulture), integerPointers));
                return result;
            }
            case TomlDateTime or DateTime or DateTimeOffset:
                return JsonValue.Create(Convert.ToString(value, CultureInfo.InvariantCulture));
            default:
                return JsonValue.Create(Convert.ToString(value, CultureInfo.InvariantCulture));
        }
    }

    private static string Escape(string key) => key.Replace("~", "~0").Replace("/", "~1");
}

public sealed class VersionComparer : IComparer<string>
{
    public static readonly VersionComparer Instance = new();

    public int Compare(string? x, string? y)
    {
        var a = (x ?? "").Split('.').Select(p => int.TryParse(p, out var n) ? n : 0).ToArray();
        var b = (y ?? "").Split('.').Select(p => int.TryParse(p, out var n) ? n : 0).ToArray();
        for (var i = 0; i < Math.Max(a.Length, b.Length); i++)
        {
            var av = i < a.Length ? a[i] : 0;
            var bv = i < b.Length ? b[i] : 0;
            if (av != bv) return av.CompareTo(bv);
        }
        return string.CompareOrdinal(x, y);
    }
}
