# AlgSpec specifications

This repository owns the AlgSpec collection: release TOML files, editorial catalog records, the format standard, templates, tests and the standalone Node.js validator. The companion [`algspec/website`](https://github.com/algspec/website) repository owns presentation and deployment.

A release is a specific immutable TOML file. An editorial recommendation is a separate catalog decision that can change without modifying that file. Reading and reuse need no GitHub account; contributing through issues or pull requests does.

## Repository map

| Path | Purpose |
|---|---|
| `contrib/<id>-<version>.toml` | Staging area for new and updated TOML drafts before editorial processing. Not validated or published. |
| `entries/<id>/<id>-<version>.toml` | One file per release. The directory, filename and `[spec]` identity must agree. |
| `catalog/<id>.json` | Editorial selection (`recommended_version` or null, optional `preview_version`) and dated notices. |
| `formats/1.1/` | Algorithm Specification 1.1 standard and stable format reference source. |
| `formats/1.2/` | Algorithm Specification 1.2 standard and stable format reference source. |
| `guides/` | Editor-maintained problem guides rendered by the website. |
| `needs/open-tasks.json` | Genuine open editorial requests; the website rotates one on the homepage. |
| `templates/` | Intentionally incomplete starter, complete example and authoring walkthrough. |
| `validator/` | Node.js CLI: offline validation, inventory protection and snapshot export. |
| `tests/` | Node test runner tests pinning validation, catalog, route and inventory behaviour. |
| `.github/` | Validation workflow, website notification after trusted merges and issue forms. |

## Offline use

You need a checkout, Node.js at the version recorded by `.node-version`, and pnpm:

```bash
git clone https://github.com/algspec/specs.git
cd specs
pnpm install --frozen-lockfile
node validator/cli.js validate .
```

The validator scans `entries/` only; `contrib/` is a staging area and is not validated or published. It parses TOML, dispatches on the quoted `format` (`1.1` or `1.2`), checks the closed schema, references, evidence/status rules, fixtures and catalog eligibility. It never executes pseudocode, runs contributor code or fetches a URL. Every run is offline and deterministic.

A contributor changing only wording can use the [website contribution guide](https://algspec.org/contribute/) or the issue forms without cloning the repository or installing frontend tools.

## Local development and tests

```bash
pnpm test
node validator/cli.js validate .
```

To produce the typed website snapshot (normally done by the website build):

```bash
node validator/cli.js validate . \
  --snapshot ../website/build/snapshot \
  --inventory ../website/inventory/published-releases.json
```

The snapshot schema is versioned separately from the TOML format edition and the public catalog API version. The website rejects unknown snapshot schema versions. The trusted byte inventory lives in the protected website repository (`inventory/published-releases.json`), outside any specs pull request, so a proposal cannot whitelist changed bytes. Pass `--inventory` when validating a proposed collection against that trusted baseline.

## Publishes release bytes, not edits

- New and updated TOML files are staged under `contrib/` first. Editors review a draft and move accepted files to `entries/<id>/<id>-<version>.toml`; only `entries/` is validated, exported and published.
- Published TOML bytes are immutable. The website production build compares against the trusted `inventory/published-releases.json` in `algspec/website`. Removing a release, changing its public path or changing one comment/whitespace byte under an existing ID and version fails.
- To correct a published release, add a new version file and update `catalog/<id>.json` separately. Never edit the earlier file and never point `/specs/<id>-<version>.toml` to a successor.
- `.gitattributes` marks TOML files as non-text so Git cannot normalise line endings. Do not run a formatter over `entries/`.
- New algorithm IDs use spelled-out lowercase names with meaningful qualifiers and a 64-character limit; keep common abbreviations in `classification.aliases`. Apply the naming review only to new or unpublished IDs and preserve published IDs, including legacy acronyms.
- First-time inventory bootstrap is an explicit editor action, shown in the validator help; it is never automatic in publication.
- Only `reviewed` or `reproduced` releases with no withdrawal notice are eligible for recommendation, and the catalog must explicitly select one. A draft cannot be recommended. A withdrawal notice overrides the embedded status for selection while preserving the embedded status for historical display.

## Routes and catalog API

The website publishes these routes under `https://algspec.org`:

| Route | Contract |
|---|---|
| `/specs/<id>/` | Current HTML page: recommendation or explanation of its absence, plus history. |
| `/specs/<id>/<version>/` | Exact release page with current notices, stable anchors and download links. |
| `/specs/<id>-<version>.toml` | HTTP 200 original bytes; `Content-Type: application/toml`, attachment filename and immutable caching. |
| `/specs/<id>.toml` | HTTP 302 to the recommended versioned file, or HTTP 404 with `no-store` when no recommendation exists. |
| `/formats/1.1/` | Field reference for format 1.1. |
| `/data/v1/catalog.json` | Machine catalog index (API v1; independent of format edition). |
| `/data/v1/<id>/<version>.json` | Parsed release plus separate site metadata and `integerPointers`. |

TOML integers are exported as decimal strings with JSON Pointer paths so signed 64-bit values survive JSON consumers. Fixture JSON strings stay unchanged in parsed release data; decoded copies are available as derived `cases.jsonl`. Always verify a digest against the original versioned TOML.

## License

Newly contributed specifications use `CC0-1.0` under the starter policy unless an editor approves another eligible license (`LICENSE`). Original validator and test code is MIT-licensed (`LICENSE-CODE`). Existing releases retain the license embedded in their TOML; third-party sources remain under their own terms.
