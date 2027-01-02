# AlgSpec specifications

This repository owns the AlgSpec collection: release TOML files, editorial catalog records, the format standard, templates, tests and the standalone Node.js validator. The companion [`algspec/website`](https://github.com/algspec/website) repository owns presentation and deployment.

A release is a specific immutable TOML file. An editorial recommendation is a separate catalog decision that can change without modifying that file. Reading and reuse need no GitHub account; contributing through issues or pull requests does.

For a new release, start with the [authoring walkthrough](templates/README.md), the [current format reference](https://algspec.org/formats/latest/) and the [current capability reference](https://algspec.org/capabilities/latest/). Use the [capability directory](https://algspec.org/capabilities/) to browse keys and earlier editions.

## Repository map

| Path | Purpose |
|---|---|
| `contrib/<id>-<version>.toml` | Staging area for new and updated TOML drafts before editorial processing. Not validated or published. |
| `entries/<id>/<id>-<version>.toml` | One file per release. The directory, filename and `[spec]` identity must agree. |
| `catalog/<id>.json` | Editorial selection (`recommended_version` or null, optional `preview_version`) and dated notices. |
| `formats/1.1/` | Algorithm Specification 1.1 standard and stable format reference source. |
| `formats/1.2/` | Algorithm Specification 1.2 standard (previous edition). |
| `formats/1.3/` | Algorithm Specification 1.3 standard (previous edition). |
| `formats/1.4/` | Algorithm Specification 1.4 standard. |
| [`capabilities/1.0.0/`](capabilities/1.0.0/) | AlgSpec Capabilities reference and frozen JSON registry shared by formats 1.2, 1.3 and 1.4. |
| `taxonomy/terms.json` | Controlled vocabulary: preferred task/domain/technique/input/tag terms, labels, definitions, ID synonyms and search phrases. |
| `taxonomy/capabilities.json` | Working registry used by the validator for Boolean questions and applicable task IDs. |
| `catalog/overlays/` | Optional reviewed editorial links for immutable historical releases awaiting a PATCH; retired automatically once an equivalent authored link is published. |
| `guides/` | Editor-maintained problem guides rendered by the website and linked bidirectionally with task pages. |
| `needs/open-tasks.json` | Genuine open editorial requests; the website rotates one on the homepage. |
| `templates/` | Intentionally incomplete starter, complete example and authoring walkthrough. |
| `validator/` | Node.js CLI: offline validation, inventory protection and snapshot export. |
| `scripts/` | Maintainer utilities, including the idempotent `migrate-format-1.3.mjs` metadata migration. |
| `tests/` | Node test runner tests pinning validation, catalog, route and inventory behaviour. |
| `.github/` | Validation workflow, website notification after trusted merges and issue forms. |

## Selecting the latest stable editions

The [format standard](formats/latest/Algorithm-Specification.md), [capability reference](capabilities/latest/AlgSpec-Capabilities.md) and [registry](capabilities/latest/capabilities.json) are relative symlinks. To promote a stable edition, point its links directly at the versioned files. Change both capability links together. The website reads these selections when building redirects. Use exact versions for reproducible builds, format baselines and published TOML.

## Releasing a capability edition

Edit `taxonomy/capabilities.json` and bump its version using the [registry versioning rules](capabilities/latest/AlgSpec-Capabilities.md#maintaining-the-registry). Copy the resulting file into a new `capabilities/<version>/` directory alongside `AlgSpec-Capabilities-<version>.md`. Keep the numbered topic headings and key tables in the reference so the website can group the definitions. Run `pnpm test` to check the copy and definitions. Preserve earlier editions and the baseline links in existing format standards. Compatible additions require no changes to published TOML.

## Offline use

You need a checkout, Node.js at the version recorded by `.node-version`, and pnpm:

```bash
git clone https://github.com/algspec/specs.git
cd specs
pnpm install --frozen-lockfile
node validator/cli.js validate .
```

The validator scans `entries/` only; `contrib/` is a staging area and is not validated or published. It parses TOML, dispatches on the quoted `format` (`1.0`, `1.1`, `1.2`, `1.3` or `1.4`), checks the closed schema, references, evidence/status rules, fixtures and catalog eligibility. For 1.2 through 1.4 collections it also validates controlled-vocabulary synonyms, capability registration and task applicability, editorial overlays, relationship targets/cycles and emits discovery diagnostics/reports. Format 1.3 and 1.4 use `draft`/`published`/`withdrawn`, require `independent_ai_review` and `human_review` dates, and recommend only published releases. Format 1.4 adds the Randomized and Probabilistic Algorithms category: randomized entries require the machine-readable `[randomness]` profile, while deterministic entries forbid it. Legacy 1.0/1.1/1.2/1.3 files retain their own schemas, bytes, status rules and public paths. It never executes pseudocode, runs contributor code or fetches a URL. Every run is offline and deterministic.

A contributor changing only wording can use the [website contribution guide](https://algspec.org/contribute/) or the issue forms without cloning the repository or installing frontend tools.

## Local development and tests

```bash
pnpm test
node validator/cli.js validate .
node scripts/migrate-format-1.3.mjs . --date 2026-12-31 --dry-run
```

The 1.3 migration script creates one PATCH release per current non-withdrawn specification, updates only the authorized `[spec]` metadata and selects the new published release in the catalog. Rerunning it skips specifications whose current release already uses format 1.3.

To produce the typed website snapshot (normally done by the website build):

```bash
node validator/cli.js validate . \
  --snapshot ../website/build/snapshot \
  --inventory ../website/inventory/published-releases.json
```

The snapshot schema (version 2) is versioned separately from the TOML format edition, capability registry version and public catalog API version. It includes the validated releases, catalog decisions, resolved taxonomy, tasks, relationship graph, suggestions, overlays and editorial discovery/change reports plus one reproducible snapshot identifier. The website rejects unknown snapshot schema versions. The trusted byte inventory lives in the protected website repository (`inventory/published-releases.json`), outside any specs pull request, so a proposal cannot whitelist changed bytes. Pass `--inventory` when validating a proposed collection against that trusted baseline.

## Publishes release bytes, not edits

- New and updated TOML files are staged under `contrib/` first. Editors review a draft and move accepted files to `entries/<id>/<id>-<version>.toml`; only `entries/` is validated, exported and published.
- Published TOML bytes are immutable. The website production build compares against the trusted `inventory/published-releases.json` in `algspec/website`. Removing a release, changing its public path or changing one comment/whitespace byte under an existing ID and version fails.
- To correct a published release, add a new version file and update `catalog/<id>.json` separately. Never edit the earlier file and never point `/specs/<id>-<version>.toml` to a successor.
- `.gitattributes` marks TOML files as non-text so Git cannot normalise line endings. Do not run a formatter over `entries/`.
- New algorithm IDs use spelled-out lowercase names with meaningful qualifiers and a 64-character limit; keep common abbreviations in `classification.aliases`. Apply the naming review only to new or unpublished IDs and preserve published IDs, including legacy acronyms.
- First-time inventory bootstrap is an explicit editor action, shown in the validator help; it is never automatic in publication.
- Only `published` format 1.3 or 1.4 releases (or legacy `reviewed`/`reproduced` releases) with no withdrawal notice are eligible for recommendation, and the catalog must explicitly select one. Drafts cannot be recommended. A withdrawal notice overrides the embedded status for selection while preserving the embedded status for historical display.

## Routes and catalog API

The website publishes these routes under `https://algspec.org`:

| Route | Contract |
|---|---|
| `/specs/<id>/` | Current HTML page: recommendation or explanation of its absence, plus history. |
| `/specs/<id>/<version>/` | Exact release page with current notices, stable anchors, discovery/capabilities metadata and download links. |
| `/specs/<id>-<version>.toml` | HTTP 200 original bytes; `Content-Type: application/toml`, attachment filename and immutable caching. |
| `/specs/<id>.toml` | HTTP 302 to the recommended versioned file, or HTTP 404 with `no-store` when no recommendation exists. |
| `/formats/latest/`, `/formats/latest/Algorithm-Specification.md` | HTTP 302 to the selected format page and its `standard.md`. |
| `/capabilities/latest/`, `/capabilities/latest/AlgSpec-Capabilities.md`, `/capabilities/latest/capabilities.json` | HTTP 302 to the selected capability page, reference and registry. All latest redirects use `Cache-Control: no-store`. |
| `/formats/1.4/` | Field and relationship reference for format 1.4 (1.3, 1.2, 1.1 and 1.0 remain). |
| `/capabilities/` | Current capability directory and links to released editions. |
| `/capabilities/<version>/` | Edition reference with `capabilities.json` and `AlgSpec-Capabilities-<version>.md` downloads. Format 1.2, 1.3 and 1.4 download URLs continue to serve edition 1.0.0. |
| `/tasks/`, `/tasks/<task-id>/` | Problem task directory and task pages with capability filters; accepted task ID synonyms redirect to preferred pages. |
| `/compare/<id-1>/<id-2>/` | Canonical current comparison for two to four method IDs rendered by the sealed Pages Worker. |
| `/compare/?a=id@version&b=…` | Exact comparison selection retaining displayed versions and notices. |
| `/catalog.json`, `/relationships.json`, `/tasks.json`, `/taxonomy.json` | Compact discovery indexes (schema 1.0) sharing one snapshot identifier. |
| `/data/v1/catalog.json` | Machine catalog index (API v1; independent of format edition). |
| `/data/v1/<id>/<version>.json` | Parsed release plus separate site metadata, `integerPointers` and snapshot identifier. |
| `/data/v1/compare/<id>.json` | Build-owned current comparison record for one method, including unavailable records. |

TOML integers are exported as decimal strings with JSON Pointer paths so signed 64-bit values survive JSON consumers. Fixture JSON strings stay unchanged in parsed release data; decoded copies are available as derived `cases.jsonl`. Always verify a digest against the original versioned TOML.

## License

Newly contributed specifications use `CC0-1.0` under the starter policy unless an editor approves another eligible license (`LICENSE`). Original validator and test code is MIT-licensed (`LICENSE-CODE`). Existing releases retain the license embedded in their TOML; third-party sources remain under their own terms.
