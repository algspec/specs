// Pins the 1.1 file validation, catalog eligibility, route identity and inventory protection rules.
// Not responsible for website rendering or deployment behavior.
// Run by dotnet test from the specs checkout.
using AlgSpec.Validator;
using Tomlyn.Model;

namespace AlgSpec.Validator.Tests;

public sealed class SpecFixture : IDisposable
{
    public string Root { get; }
    public string CollectionRoot { get; } = FindCollectionRoot();

    public SpecFixture()
    {
        Root = Path.Combine(Path.GetTempPath(), "algspec-tests-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Root);
    }

    public ParsedRelease Parse(string id, string version, Func<string, string>? mutate = null, bool forPublication = true, string? fileName = null, string? directoryName = null)
    {
        var source = Path.Combine(CollectionRoot, "entries", id, $"{id}-{version}.toml");
        var text = File.ReadAllText(source);
        if (mutate is not null) text = mutate(text);
        var directory = Path.Combine(Root, directoryName ?? id);
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, fileName ?? $"{id}-{version}.toml");
        File.WriteAllText(path, text);
        var findings = new Findings();
        var release = SpecFileValidator.Validate(path, Root, findings, forPublication);
        LastFindings = findings;
        return release!;
    }

    public Findings LastFindings { get; private set; } = new();

    public (ParsedRelease? Release, Findings Findings) Inspect(string id, string version, Func<string, string>? mutate = null, bool forPublication = true)
    {
        var source = Path.Combine(CollectionRoot, "entries", id, $"{id}-{version}.toml");
        var text = File.ReadAllText(source);
        if (mutate is not null) text = mutate(text);
        var directory = Path.Combine(Root, id);
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, $"{id}-{version}.toml");
        File.WriteAllText(path, text);
        var findings = new Findings();
        var release = SpecFileValidator.Validate(path, Root, findings, forPublication);
        LastFindings = findings;
        return (release, findings);
    }

    public static string AppendReviewed(string text) => text
        .Replace("status = \"draft\"", "status = \"reviewed\"", StringComparison.Ordinal)
        + """

[[reviews]]
id = "editorial-1"
kind = "editorial"
reviewer = "Independent Editor"
date = "2026-12-28"
result = "pass"
report = "Read the contract, method, checks and cases and found no blocking defect."
independent = true
""";

    public static string FindCollectionRoot()
    {
        var directory = new DirectoryInfo(AppContext.BaseDirectory);
        while (directory is not null)
        {
            if (Directory.Exists(Path.Combine(directory.FullName, "entries")) && Directory.Exists(Path.Combine(directory.FullName, "catalog")))
                return directory.FullName;
            directory = directory.Parent;
        }
        throw new InvalidOperationException("Could not locate the specs collection root.");
    }

    public void Dispose()
    {
        try { Directory.Delete(Root, recursive: true); }
        catch (IOException) { }
    }
}

public sealed class ValidationTests : IClassFixture<SpecFixture>
{
    private readonly SpecFixture _fixture;
    public ValidationTests(SpecFixture fixture) => _fixture = fixture;

    [Fact]
    public void UnmodifiedExampleIsValidForPublication()
    {
        var release = _fixture.Parse("sliding-argmax-deque", "1.0.1");
        Assert.NotNull(release);
        Assert.DoesNotContain(_fixture.LastFindings.Items, f => f.Severity is "error" or "publication");
        Assert.Equal("/specs/sliding-argmax-deque-1.0.1.toml", Inventory.PublicPath(release!.Identity.Id, release.Identity.Version));
    }

    [Fact]
    public void WrongCanonicalHostIsRejected()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("https://algspec.org/specs/sliding-argmax-deque-1.0.1.toml", "http://example.org/specs/sliding-argmax-deque-1.0.1.toml"));
        Assert.Contains(findings.Items, f => f.Code == "invalid-canonical-url");
    }

    [Fact]
    public void VersionChangeWithoutCanonicalUrlUpdateIsRejected()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("version = \"1.0.1\"", "version = \"1.0.2\""));
        Assert.Contains(findings.Items, f => f.Code == "invalid-canonical-url");
    }

    [Fact]
    public void DraftMayOmitCanonicalUrlOfflineButNotForPublication()
    {
        var remove = (string text) => string.Join("\n", text.Split('\n').Where(line => !line.StartsWith("canonical_url =", StringComparison.Ordinal)));
        var (_, offline) = _fixture.Inspect("sliding-argmax-deque", "1.0.1", remove, forPublication: false);
        Assert.DoesNotContain(offline.Items, f => f.Severity == "error" && f.Code == "missing-canonical-url");
        var (_, publication) = _fixture.Inspect("sliding-argmax-deque", "1.0.1", remove, forPublication: true);
        Assert.Contains(publication.Items, f => f.Code == "publication-canonical-url-missing");
    }

    [Fact]
    public void UnknownFieldIsRejected()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("implementation = \"moderate\"", "implementation = \"moderate\"\nrating = \"five stars\""));
        Assert.Contains(findings.Items, f => f.Code == "unknown-key");
    }

    [Fact]
    public void DeterministicAndRandomizedCannotCoexist()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("properties = [\"deterministic\", \"exact\", \"online\"]", "properties = [\"deterministic\", \"randomized\", \"exact\", \"online\"]"));
        Assert.Contains(findings.Items, f => f.Code == "classification-conflict");
    }

    [Fact]
    public void SupersessionPartialNeedsSuccessorRelation()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("supersession = \"unknown\"", "supersession = \"partial\""));
        Assert.Contains(findings.Items, f => f.Code == "missing-successor");
    }

    [Fact]
    public void MeasuredScenarioNeedsProtocolAndObservations()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("basis = \"analytical\"", "basis = \"measured\""));
        Assert.Contains(findings.Items, f => f.Code == "missing-field" && f.Path.Contains("protocol", StringComparison.Ordinal));
        Assert.Contains(findings.Items, f => f.Code == "missing-field" && f.Path.Contains("runs", StringComparison.Ordinal));
    }

    [Fact]
    public void JudgmentScenarioForbidsObservations()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("basis = \"analytical\"", "basis = \"judgment\""));
        Assert.Contains(findings.Items, f => f.Code == "forbidden-observation");
    }

    [Fact]
    public void ReproducedStatusRequiresTwoCompleteReproductionRecords()
    {
        var reviewed = SpecFixture.AppendReviewed(File.ReadAllText(Path.Combine(_fixture.CollectionRoot, "entries", "sliding-argmax-deque", "sliding-argmax-deque-1.0.1.toml")));
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1", _ => reviewed.Replace("status = \"reviewed\"", "status = \"reproduced\"", StringComparison.Ordinal));
        Assert.Contains(findings.Items, f => f.Code == "missing-reproduction");
    }

    [Fact]
    public void DuplicateJsonKeyInFixtureIsRejected()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1",
            text => text.Replace("input = '{\"x\": [5, 5, 1], \"k\": 2}'", "input = '{\"x\": [5, 5, 1], \"x\": [5], \"k\": 2}'"));
        Assert.Contains(findings.Items, f => f.Code == "duplicate-json-key");
    }

    [Fact]
    public void LocalFilenameMismatchIsWarningOfflineAndPublicationError()
    {
        var source = File.ReadAllText(Path.Combine(_fixture.CollectionRoot, "entries", "sliding-argmax-deque", "sliding-argmax-deque-1.0.1.toml"));
        var directory = Path.Combine(_fixture.Root, "renamed");
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, "notes.toml");
        File.WriteAllText(path, source);
        var offline = new Findings();
        SpecFileValidator.Validate(path, _fixture.Root, offline, forPublication: false);
        Assert.Contains(offline.Items, f => f.Code == "filename-mismatch" && f.Severity == "warning");
        var publication = new Findings();
        SpecFileValidator.Validate(path, _fixture.Root, publication, forPublication: true);
        Assert.Contains(publication.Items, f => f.Code == "publication-filename-mismatch");
    }

    [Fact]
    public void IdEndingInDigitsAndMultiDigitVersionRouteIsIntact()
    {
        var release = _fixture.Parse("sliding-argmax-deque", "1.0.1", text => text
            .Replace("id = \"sliding-argmax-deque\"", "id = \"fft-2\"")
            .Replace("version = \"1.0.1\"", "version = \"1.10.3\"")
            .Replace("https://algspec.org/specs/sliding-argmax-deque-1.10.3.toml", "https://algspec.org/specs/fft-2-1.10.3.toml")
            .Replace("https://algspec.org/specs/sliding-argmax-deque-1.0.1.toml", "https://algspec.org/specs/fft-2-1.10.3.toml")
            .Replace("entries/sliding-argmax-deque/sliding-argmax-deque-1.0.1.toml", "entries/fft-2/fft-2-1.10.3.toml"), fileName: "fft-2-1.10.3.toml", directoryName: "fft-2");
        Assert.NotNull(release);
        Assert.Equal("fft-2", release!.Identity.Id);
        Assert.Equal("fft-2-1.10.3.toml", release.Identity.FileName);
    }

    [Fact]
    public void PublicationRequiresDirectoryToMatchId()
    {
        var (_, findings) = _fixture.Inspect("sliding-argmax-deque", "1.0.1", forPublication: true);
        Assert.DoesNotContain(findings.Items, f => f.Code == "publication-directory-mismatch");
        var directory = Path.Combine(_fixture.Root, "wrong-directory");
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, "sliding-argmax-deque-1.0.1.toml");
        File.Copy(Path.Combine(_fixture.CollectionRoot, "entries", "sliding-argmax-deque", "sliding-argmax-deque-1.0.1.toml"), path, overwrite: true);
        var mismatched = new Findings();
        SpecFileValidator.Validate(path, _fixture.Root, mismatched, forPublication: true);
        Assert.Contains(mismatched.Items, f => f.Code == "publication-directory-mismatch");
    }

    [Fact]
    public void InventoryRejectsRemovedOrChangedAndAcceptsNew()
    {
        var release = _fixture.Parse("sliding-argmax-deque", "1.0.1");
        var trusted = new Dictionary<string, InventoryEntry>
        {
            ["sliding-argmax-deque@1.0.1"] = new("sliding-argmax-deque", "1.0.1", release.Bytes, release.Sha256, "/specs/sliding-argmax-deque-1.0.1.toml", "1.1"),
            ["sliding-argmax-deque@1.0.0"] = new("sliding-argmax-deque", "1.0.0", 1, "00", "/specs/sliding-argmax-deque-1.0.0.toml", "1.1"),
        };
        var current = new Dictionary<string, ParsedRelease> { ["sliding-argmax-deque@1.0.1"] = release };
        var findings = new Findings();
        Inventory.Compare(trusted, current, findings);
        Assert.Contains(findings.Items, f => f.Code == "release-removed");
        trusted.Remove("sliding-argmax-deque@1.0.0");
        trusted["sliding-argmax-deque@1.0.1"] = trusted["sliding-argmax-deque@1.0.1"] with { Sha256 = new string('a', 64) };
        findings = new Findings();
        Inventory.Compare(trusted, current, findings);
        Assert.Contains(findings.Items, f => f.Code == "release-changed");
    }
}

public sealed class CatalogTests : IClassFixture<SpecFixture>
{
    private readonly SpecFixture _fixture;
    public CatalogTests(SpecFixture fixture) => _fixture = fixture;

    private string WriteCatalog(string id, string json)
    {
        var directory = Path.Combine(_fixture.Root, "catalog");
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, $"{id}.json");
        File.WriteAllText(path, json);
        return path;
    }

    [Fact]
    public void DraftCannotBeRecommended()
    {
        var release = _fixture.Parse("sliding-argmax-deque", "1.0.1");
        var releases = new Dictionary<string, ParsedRelease> { ["sliding-argmax-deque@1.0.1"] = release };
        WriteCatalog("sliding-argmax-deque", """
{"id":"sliding-argmax-deque","recommended_version":"1.0.1","preview_version":"1.0.1","notices":[]}
""");
        var findings = new Findings();
        CatalogValidator.Validate(_fixture.Root, releases, findings, forPublication: true);
        Assert.Contains(findings.Items, f => f.Code == "ineligible-recommendation");
    }

    [Fact]
    public void ReviewedReleaseCanBeRecommendedAndWithdrawalOverridesIt()
    {
        var release = _fixture.Parse("sliding-argmax-deque", "1.0.1", SpecFixture.AppendReviewed);
        var releases = new Dictionary<string, ParsedRelease> { ["sliding-argmax-deque@1.0.1"] = release };
        WriteCatalog("sliding-argmax-deque", """
{"id":"sliding-argmax-deque","recommended_version":"1.0.1","preview_version":null,"notices":[]}
""");
        var ok = new Findings();
        var decisions = CatalogValidator.Validate(_fixture.Root, releases, ok, forPublication: true);
        Assert.DoesNotContain(ok.Items, f => f.Severity is "error" or "publication");
        Assert.Equal("recommended", decisions["sliding-argmax-deque"].RecommendedVersion is null ? "none" : "recommended");
        Assert.Equal("reviewed", CatalogValidator.EffectiveStatus(release, decisions));

        WriteCatalog("sliding-argmax-deque", """
{"id":"sliding-argmax-deque","recommended_version":"1.0.1","preview_version":null,"notices":[{"version":"1.0.1","severity":"withdrawn","date":"2026-12-29","reason":"Fixture defect."}]}
""");
        var withdrawn = new Findings();
        var withdrawnDecisions = CatalogValidator.Validate(_fixture.Root, releases, withdrawn, forPublication: true);
        Assert.Contains(withdrawn.Items, f => f.Code == "ineligible-recommendation");
        Assert.Equal("withdrawn", CatalogValidator.EffectiveStatus(release, withdrawnDecisions));
        Assert.Equal("reviewed", release.Identity.Status);
    }
}
