// Command-line entry point for offline validation, inventory protection and snapshot export.
// Not responsible for schema rules, catalog semantics or website rendering.
// Invoked by contributors and by the website build preparation script.
using System.Diagnostics;
using System.Text.Json;
using AlgSpec.Validator;

var options = Options.Parse(args);
if (options is null || options.ShowHelp)
{
    Console.Error.WriteLine("Usage: algspec-validator validate [collection] [--snapshot <dir>] [--inventory <file>] [--bootstrap-inventory <file>] [--specs-sha <sha>] [--json]");
    return options is null ? 2 : 0;
}
if (!Directory.Exists(options.Collection))
{
    Console.Error.WriteLine($"Collection directory not found: {options.Collection}");
    return 2;
}

var findings = new Findings();
var releases = new Dictionary<string, ParsedRelease>(StringComparer.Ordinal);
var entriesDir = Path.Combine(options.Collection, "entries");
var files = Directory.Exists(entriesDir)
    ? Directory.EnumerateFiles(entriesDir, "*.toml", SearchOption.AllDirectories).OrderBy(f => f, StringComparer.Ordinal).ToList()
    : new List<string>();
if (files.Count == 0)
    findings.Error("no-entries", "entries", "", "No release files were found under entries/.");

var publicationMode = options.SnapshotDirectory is not null;
foreach (var file in files)
{
    var release = SpecFileValidator.Validate(file, options.Collection, findings, forPublication: publicationMode);
    if (release is null) continue;
    var key = release.Identity.Id + "@" + release.Identity.Version;
    if (!releases.TryAdd(key, release))
        findings.Error("duplicate-release", release.SourcePath, "spec/id", $"Duplicate release pair '{key}'.", actual: releases[key].SourcePath);
}

var decisions = CatalogValidator.Validate(options.Collection, releases, findings, publicationMode);
var specsCommit = options.SpecsSha ?? ResolveGitCommit(options.Collection);

var inventoryPath = options.InventoryPath ?? (options.BootstrapInventoryPath is null && publicationMode
    ? Path.Combine(options.Collection, "inventory", "published-inventory.json")
    : null);
if (options.BootstrapInventoryPath is null && inventoryPath is not null)
{
    var trusted = Inventory.Load(inventoryPath, findings);
    if (trusted is not null) Inventory.Compare(trusted, releases, findings);
}

var blocking = findings.HasErrors || (publicationMode && findings.HasPublicationErrors);
if (blocking)
{
    Report(findings, options.Json);
    return 1;
}

if (options.BootstrapInventoryPath is not null)
{
    Inventory.Write(options.BootstrapInventoryPath, releases.Values);
    Console.Error.WriteLine($"Wrote initial published inventory: {Path.GetFullPath(options.BootstrapInventoryPath)}");
}

if (options.SnapshotDirectory is not null)
{
    var snapshot = SnapshotExporter.Build(releases, decisions, specsCommit);
    SnapshotExporter.Write(options.SnapshotDirectory, snapshot);
    Console.Error.WriteLine($"Wrote snapshot: {Path.GetFullPath(Path.Combine(options.SnapshotDirectory, "snapshot.json"))}");
}

if (options.Json)
{
    var payload = new
    {
        ok = !blocking,
        collection = Path.GetFullPath(options.Collection),
        releases = releases.Count,
        findings = findings.Ordered().Select(f => new { f.Code, f.Severity, f.File, f.Path, f.Message, f.Expected, f.Actual }),
    };
    Console.WriteLine(JsonSerializer.Serialize(payload, new JsonSerializerOptions { WriteIndented = true }));
}
else
{
    Report(findings, json: false);
    if (!findings.HasErrors)
    {
        var catalogText = Directory.Exists(Path.Combine(options.Collection, "catalog")) ? "catalog checked" : "catalog absent (warnings)";
        Console.WriteLine($"Validated {releases.Count} release(s); {catalogText}.");
    }
}
return 0;

static void Report(Findings findings, bool json)
{
    if (json) return;
    foreach (var f in findings.Ordered())
    {
        var location = f.Line is null ? f.File : $"{f.File}:{f.Line}:{f.Column ?? 1}";
        var expected = f.Expected is null ? "" : $" expected={Quote(f.Expected)}";
        var actual = f.Actual is null ? "" : $" actual={Quote(f.Actual)}";
        var stream = f.Severity == "warning" ? Console.Error : Console.Error;
        stream.WriteLine($"{location}: {f.Severity} {f.Code} {f.Path}: {f.Message}{expected}{actual}");
    }
}

static string Quote(string value) => "'" + value.Replace("'", "\\'", StringComparison.Ordinal) + "'";

static string ResolveGitCommit(string collection)
{
    try
    {
        var start = new ProcessStartInfo("git", ["-C", collection, "rev-parse", "HEAD"])
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
        };
        using var process = Process.Start(start);
        if (process is null) return "unknown";
        var output = process.StandardOutput.ReadToEnd().Trim();
        process.WaitForExit(5000);
        return process.ExitCode == 0 && output.Length >= 7 ? output : "unknown";
    }
    catch (Exception)
    {
        return "unknown";
    }
}

sealed class Options
{
    public string Command { get; private set; } = "validate";
    public string Collection { get; private set; } = ".";
    public string? SnapshotDirectory { get; private set; }
    public string? InventoryPath { get; private set; }
    public string? BootstrapInventoryPath { get; private set; }
    public string? SpecsSha { get; private set; }
    public bool Json { get; private set; }
    public bool ShowHelp { get; private set; }

    public static Options? Parse(string[] args)
    {
        var result = new Options();
        var index = 0;
        if (args.Length == 0) return null;
        if (args[0] is "help" or "--help" or "-h") { result.ShowHelp = true; return result; }
        if (args[0] is "validate" or "snapshot") { result.Command = args[0]; index = 1; }
        for (; index < args.Length; index++)
        {
            var arg = args[index];
            switch (arg)
            {
                case "--snapshot": if (!Next(args, ref index, out var snapshot)) return null; result.SnapshotDirectory = snapshot; break;
                case "--inventory": if (!Next(args, ref index, out var inventory)) return null; result.InventoryPath = inventory; break;
                case "--bootstrap-inventory": if (!Next(args, ref index, out var bootstrap)) return null; result.BootstrapInventoryPath = bootstrap; break;
                case "--specs-sha": if (!Next(args, ref index, out var sha)) return null; result.SpecsSha = sha; break;
                case "--json": result.Json = true; break;
                case "--help" or "-h": result.ShowHelp = true; break;
                default:
                    if (arg.StartsWith("--", StringComparison.Ordinal) || result.Collection != ".") return null;
                    result.Collection = arg;
                    break;
            }
        }
        if (result.BootstrapInventoryPath is not null && result.InventoryPath is not null) return null;
        if (result.Command == "snapshot" && result.SnapshotDirectory is null) return null;
        return result;
    }

    private static bool Next(string[] args, ref int index, out string value)
    {
        value = "";
        if (index + 1 >= args.Length) return false;
        value = args[++index];
        return true;
    }
}
