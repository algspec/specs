# AlgSpec specs — agent guide

- The collection is offline data. Validate with `dotnet run --project validator -- validate .`; tests with `dotnet test AlgSpec.slnx`.
- Never modify bytes of a published file under `entries/`. Add a new version file. The trusted published-byte inventory lives in the protected website repository at `website/inventory/published-releases.json`, not in this change set.
- Catalog decisions and notices live only in `catalog/<id>.json`. Status in TOML is embedded; effective status comes from a withdrawal notice.
- Only reviewed/reproduced releases with no withdrawal notice may be recommended. Never infer a recommendation from ordering or status.
- `*.toml` is marked `-text` in `.gitattributes`; do not format release files.
- The website consumes `validator` snapshot output. Keep snapshot, catalog API and TOML format versions independent.
