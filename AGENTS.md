# AlgSpec specs — agent guide

- Read `README.md` for repository layout, routes and authoring flow. This repository is the only source of truth for release TOML, editorial catalog records, the format standard, templates and the validator.
- Toolchain: Node `26.7.0` (`.node-version`) and pnpm `12.29.0` (`packageManager`). Install locked dependencies with `pnpm install --frozen-lockfile`; a content contributor needs this checkout, Node and pnpm.

## Commands

- Offline validation: `node validator/cli.js validate .`
- Tests (node:test): `pnpm test`
- Validate against the trusted published inventory in the sibling website repo: `node validator/cli.js validate . --inventory ../website/inventory/published-releases.json`
- Full website snapshot (normally run by the website build): `node validator/cli.js validate . --snapshot ../website/build/snapshot --inventory ../website/inventory/published-releases.json`

## Invariants an agent will break

- `contrib/` is a staging area for new and updated TOML drafts, not part of the published collection. Only `entries/` is validated, exported and published; editors promote accepted `contrib/<id>-<version>.toml` files to `entries/<id>/<id>-<version>.toml`.
- Never modify bytes of a published file under `entries/<id>/<id>-<version>.toml`, including comments or whitespace. Add a new version file; inventory comparison rejects changed bytes. `entries/` must match `id`, filename and directory exactly.
- The trusted published-byte inventory lives in the protected website repository at `website/inventory/published-releases.json`, not in this change set. A specs pull request cannot whitelist changed bytes; new releases are allowed additions until the website inventory is updated after verified deployment.
- Catalog decisions and notices live only in `catalog/<id>.json`. Status in TOML is embedded; effective status comes from a withdrawal notice.
- Only explicitly selected `reviewed` or `reproduced` releases with no withdrawal notice may be recommended. Never infer a recommendation from ordering, date or status. A draft cannot be recommended; a withdrawal overrides selection while the historical embedded status stays visible.
- `*.toml` is marked `-text` in `.gitattributes`; never run a formatter over `entries/`.
- The validator is offline and deterministic: it never evaluates pseudocode, fetches URLs or executes contributor code. Do not add network or execution behavior to validation.
- Keep the TOML format edition, snapshot schema and public catalog API independently versioned. The website consumes snapshot output and rejects unknown schema versions.
- Generated dependency and coverage outputs (`node_modules/`, `coverage/`) are never hand-edited.
