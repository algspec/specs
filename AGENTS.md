# AlgSpec specs — agent guide

- Read `README.md` for repository layout, routes and authoring flow. This repository is the only source of truth for release TOML, editorial catalog records, the format standard, templates, taxonomy and the validator; `../website` owns presentation/deployment and consumes the validator snapshot.
- Toolchain: Node `26.7.0` (`.node-version`, used by CI) and pnpm `12.29.0` (`packageManager`). Install locked dependencies with `pnpm install --frozen-lockfile`; a content contributor needs only this checkout, Node and pnpm.

## Commands

- Offline validation: `node validator/cli.js validate .` (or `pnpm validate`).
- Tests (node:test, temporary fixtures; they do not validate the current `entries/` collection): `pnpm test`. Focus a file or test with `node --test tests/<file>.test.js` or `node --test --test-name-pattern "<pattern>" tests/<file>.test.js`.
- Validate against the trusted published inventory in the sibling website repo: `node validator/cli.js validate . --inventory ../website/inventory/published-releases.json` (the CI check).
- Full website snapshot (normally run by the website build): `node validator/cli.js validate . --snapshot ../website/build/snapshot --inventory ../website/inventory/published-releases.json`. `--snapshot` enables publication mode, so publication-only errors (such as a missing `canonical_url` or catalog record) block; `--json` prints machine-readable findings.

## Invariants an agent will break

- `contrib/` is a staging area for new and updated TOML drafts, not part of the published collection. Only `entries/` is validated, exported and published; editors promote accepted `contrib/<id>-<version>.toml` files to `entries/<id>/<id>-<version>.toml`. To validate a draft locally, temporarily copy it to `entries/<id>/<id>-<version>.toml`, run the validator, then remove the temporary copy before committing.
- Never modify bytes of a published file under `entries/<id>/<id>-<version>.toml`, including comments or whitespace. Add a new version file; inventory comparison rejects changed bytes. `entries/` must match `id`, filename and directory exactly. New releases use `format = "1.3"` and `spec.format_url = "https://algspec.org/formats/1.3/"`; preserve legacy 1.0/1.1/1.2 files. New algorithm IDs are lowercase spelled-out names with hyphens and meaningful qualifiers (maximum 64 characters); put common abbreviations in `classification.aliases` and preserve published IDs.
- The trusted published-byte inventory lives in the protected website repository at `../website/inventory/published-releases.json`, not in this change set. A specs pull request cannot whitelist changed bytes; new releases are allowed additions until the website inventory is updated after verified deployment. `--bootstrap-inventory` is an explicit editor action, never a way to approve a PR.
- Catalog decisions and notices live only in `catalog/<id>.json`. Status in TOML is embedded; effective status comes from a withdrawal notice.
- Only explicitly selected format 1.3 `published` releases (or legacy 1.2 `reviewed`/`reproduced` releases) with no withdrawal notice may be recommended. Never infer a recommendation from ordering, date or status. A draft cannot be recommended; a withdrawal overrides selection while the historical embedded status stays visible.
- `*.toml` is marked `-text` in `.gitattributes`; never run a formatter over `entries/`.
- The validator is offline and deterministic: it never evaluates pseudocode, fetches URLs or executes contributor code. Do not add network or execution behavior to validation.
- `taxonomy/terms.json` and `taxonomy/capabilities.json` are editor registries. Synonym resolution must reject chains/cycles/conflicts/remapping canonical IDs; capability keys require one stable definition and applicable tasks; unfamiliar task IDs remain provisional rather than invalid. The validator reads only `taxonomy/`. Release registry changes under a new `capabilities/<version>/` with the matching JSON and Markdown reference. Preserve frozen editions and format baselines. The website builds format-specific download aliases. `catalog/overlays/` links are editorial, validated against exact releases/citations/cycles, retired once superseded by an authored link, and never alter historical TOML bytes.
- Snapshot schema 2 is the boundary with `../website`. It includes snapshot id, resolved taxonomy/tasks, relationship graph, suggestions, overlays, reports and legacy 1.0/1.1/1.2 plus 1.3 releases. Keep the public discovery-index contract (`schema: "1.0"`, shared snapshot) deterministic and sorted as specified.
- Keep the TOML format edition, snapshot schema and public catalog API independently versioned. The website consumes snapshot output and rejects unknown schema versions.
- Generated dependency and coverage outputs (`node_modules/`, `coverage/`) are never hand-edited.
