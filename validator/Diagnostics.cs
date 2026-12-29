// Collects validator findings and renders them in a stable, source-ordered form.
// Not responsible for parsing TOML or deciding whether a collection may publish.
// Shared by the file, catalog and inventory validators.
namespace AlgSpec.Validator;

public sealed record Finding(
    string Code,
    string Severity,
    string File,
    string Path,
    string Message,
    int? Line = null,
    int? Column = null,
    string? Expected = null,
    string? Actual = null);

public sealed class Findings
{
    private readonly List<Finding> _items = new();

    public IReadOnlyList<Finding> Items => _items;

    public bool HasErrors => _items.Any(f => f.Severity == "error");

    public bool HasPublicationErrors => _items.Any(f => f.Severity is "error" or "publication");

    public void Error(string code, string file, string path, string message, string? expected = null, string? actual = null, int? line = null, int? column = null) =>
        _items.Add(new Finding(code, "error", file, path, message, line, column, expected, actual));

    public void Publication(string code, string file, string path, string message, string? expected = null, string? actual = null) =>
        _items.Add(new Finding(code, "publication", file, path, message, null, null, expected, actual));

    public void Warning(string code, string file, string path, string message, string? expected = null, string? actual = null) =>
        _items.Add(new Finding(code, "warning", file, path, message, null, null, expected, actual));

    public void AddRange(IEnumerable<Finding> findings) => _items.AddRange(findings);

    public IEnumerable<Finding> Ordered() => _items
        .OrderBy(f => f.File, StringComparer.Ordinal)
        .ThenBy(f => f.Line ?? int.MaxValue)
        .ThenBy(f => f.Column ?? int.MaxValue)
        .ThenBy(f => f.Code, StringComparer.Ordinal)
        .ThenBy(f => f.Path, StringComparer.Ordinal);
}
