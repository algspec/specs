// Loads, compares and writes the trusted published-release inventory keyed by ID and version.
// Not responsible for parsing TOML or deciding editorial eligibility.
// Used by the CLI before a snapshot or deployment may be produced.
using System.Text.Json;
using System.Text.Json.Nodes;

namespace AlgSpec.Validator;

public sealed record InventoryEntry(string Id, string Version, long Bytes, string Sha256, string PublicPath, string Format);

public static class Inventory
{
    public static Dictionary<string, InventoryEntry>? Load(string path, Findings findings)
    {
        if (!File.Exists(path))
        {
            findings.Error("inventory-missing", path, "", "The established published inventory is unavailable.");
            return null;
        }
        try
        {
            var root = JsonNode.Parse(File.ReadAllBytes(path)) as JsonObject;
            if (root is null || root["releases"] is not JsonObject releasesNode)
            {
                findings.Error("inventory-shape", path, "releases", "Inventory must contain a releases object.");
                return null;
            }
            var result = new Dictionary<string, InventoryEntry>(StringComparer.Ordinal);
            foreach (var pair in releasesNode)
            {
                if (pair.Value is not JsonObject item)
                {
                    findings.Error("inventory-shape", path, pair.Key, "Inventory entry must be an object.");
                    continue;
                }
                var id = String(item, "id");
                var version = String(item, "version");
                var sha = String(item, "sha256");
                var publicPath = String(item, "publicPath");
                var format = String(item, "format");
                var bytes = item["bytes"]?.GetValue<long>() ?? -1;
                if (id is null || version is null || sha is null || publicPath is null || format is null || bytes < 0)
                {
                    findings.Error("inventory-entry", path, pair.Key, "Inventory entry is missing required fields.");
                    continue;
                }
                var key = id + "@" + version;
                if (!string.Equals(key, pair.Key, StringComparison.Ordinal))
                    findings.Error("inventory-key", path, pair.Key, "Inventory key must equal id@version.", key, pair.Key);
                else if (!result.TryAdd(key, new InventoryEntry(id, version, bytes, sha, publicPath, format)))
                    findings.Error("inventory-duplicate", path, pair.Key, "Duplicate inventory key.");
            }
            return result;
        }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or FormatException)
        {
            findings.Error("inventory-json", path, "", ex.Message);
            return null;
        }
    }

    public static void Compare(IReadOnlyDictionary<string, InventoryEntry> trusted, IReadOnlyDictionary<string, ParsedRelease> current, Findings findings)
    {
        foreach (var (key, entry) in trusted)
        {
            if (!current.TryGetValue(key, out var release))
            {
                findings.Error("release-removed", "inventory", key, "A published release is missing from the collection.", entry.PublicPath, "missing");
                continue;
            }
            if (release.Identity.Id + "@" + release.Identity.Version != key)
                findings.Error("release-reassigned", release.SourcePath, "spec/id", "Release identity changed.", key, release.Identity.Id + "@" + release.Identity.Version);
            if (release.Sha256 != entry.Sha256)
                findings.Error("release-changed", release.SourcePath, "bytes", "Published release bytes changed. Publish a new version instead.", entry.Sha256, release.Sha256);
            if (release.Bytes != entry.Bytes)
                findings.Error("release-changed", release.SourcePath, "bytes", "Published release byte count changed.", entry.Bytes.ToString(), release.Bytes.ToString());
            var expectedPublic = PublicPath(release.Identity.Id, release.Identity.Version);
            if (entry.PublicPath != expectedPublic)
                findings.Error("release-path-changed", "inventory", key, "Published public path changed.", entry.PublicPath, expectedPublic);
        }
    }

    public static string PublicPath(string id, string version) => $"/specs/{id}-{version}.toml";

    public static void Write(string path, IEnumerable<ParsedRelease> releases)
    {
        var directory = Path.GetDirectoryName(Path.GetFullPath(path));
        if (!string.IsNullOrEmpty(directory)) Directory.CreateDirectory(directory);
        var releaseNodes = new JsonObject();
        foreach (var release in releases.OrderBy(r => r.Identity.Id, StringComparer.Ordinal).ThenBy(r => r.Identity.Version, StringComparer.Ordinal))
        {
            var key = release.Identity.Id + "@" + release.Identity.Version;
            releaseNodes[key] = new JsonObject
            {
                ["id"] = release.Identity.Id,
                ["version"] = release.Identity.Version,
                ["format"] = release.Identity.Format,
                ["bytes"] = release.Bytes,
                ["sha256"] = release.Sha256,
                ["publicPath"] = PublicPath(release.Identity.Id, release.Identity.Version),
                ["sourcePath"] = release.SourcePath,
            };
        }
        var root = new JsonObject
        {
            ["schemaVersion"] = 1,
            ["releases"] = releaseNodes,
        };
        File.WriteAllText(path, root.ToJsonString(new JsonSerializerOptions { WriteIndented = true }) + "\n");
    }

    private static string? String(JsonObject item, string key) =>
        item[key] is JsonValue value && value.TryGetValue<string>(out var text) ? text : null;
}
