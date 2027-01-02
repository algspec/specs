# Contributing to AlgSpec specifications

You do not need frontend tools to contribute. Use the smallest route that matches what you know. The website’s [contribution page](https://algspec.org/contribute/) assembles a report locally and opens the matching issue form.

## Routes by what you know

| Action | Minimum information | Destination |
|---|---|---|
| Correct wording | Section, proposed wording, reason | Pull request or correction issue |
| Report a counterexample | Exact release, input, expected behavior, observed behavior | Counterexample issue |
| Report reuse | Release, language, outcome, optional public link | Evidence issue |
| Supply measurements | Operation, workload, hardware, build, protocol, runs, date, values, limitations | Evidence issue |
| Reproduce an entry | Implementation revision, independence, checks run, failures, report | Reproduction review evidence |
| Propose an algorithm | Problem, method, alternatives, distinctive value, source or derivation | Proposal issue |
| Submit a full entry | One TOML file plus provenance and contribution terms | Pull request staging it under `contrib/` |
| Suggest a connection | Declaring ID/version, target ID/name, kind, reason, conditions and comparison sources for compared-with | Reviewed link-only PATCH to a new release |
| Register a capability or task phrase | One Boolean question, applicable task IDs, positive example and contrasting case | Catalog vocabulary review and registry update |

Unsure whether a defect comes from the TOML or the renderer? Open it in either repository. Maintainers will transfer or cross-link it and keep your original reproduction steps. Rendering, layout, accessibility and deployment defects belong in `algspec/website`.

## Rules that are not negotiable

1. **Never change a published release file.** Stage new and updated TOML files under `contrib/`; editors move accepted files to `entries/<id>/`. Leave earlier release bytes identical, including comments and whitespace. The trusted byte inventory lives in the protected website repository; pull request checks compare the collection against it.
2. **A release identifies itself.** The filename is `<id>-<version>.toml`; `spec.canonical_url` is `https://algspec.org/specs/<id>-<version>.toml`; new releases declare `format = "1.4"` and `spec.format_url = "https://algspec.org/formats/1.4/"`. Older 1.0–1.3 releases remain readable in place with their historical schemas, statuses and bytes. New IDs spell out the established algorithm name with lowercase words, hyphens and meaningful qualifiers, up to 64 characters; put common abbreviations in `classification.aliases` and update references before publication. Preserve published IDs, including legacy acronyms. A draft may omit `canonical_url` offline, but a catalog publication may not.
3. **The catalog is separate.** Editorial selection and notices live in `catalog/<id>.json`, never inside a release TOML. Ask an editor to change recommendation or add a notice.
4. **License and provenance.** New contributions use `CC0-1.0` unless an editor approves another eligible license. Confirm you have the right to submit the material; keep citations and third-party provenance visible. Apply the same accountability to AI-assisted entries and state what you independently checked.
5. **Evidence is explicit.** Do not invent reviews, benchmarks, sources or status. Format 1.3 and 1.4 `published` is an author declaration that an AI agent completed all feasible testing across schema validation, reference implementation, functional, boundary, differential and performance categories. Independent AI review includes reproduction and remains optional; both validation dates may be blank. Record `independent_ai_review` and `human_review` only when the corresponding qualifying review actually occurred. Legacy 1.2 `reviewed`/`reproduced` rules remain unchanged.
6. **No execution during validation.** The validator never fetches URLs, runs downloaded code or evaluates pseudocode. Treat external links as citations.

## Adding a release

1. Copy `templates/starter.toml` to `<id>-<version>.toml`. Use `templates/example.toml` and the [current format reference](https://algspec.org/formats/latest/) for the complete sections. The starter is intentionally incomplete. Add practical `[discovery]` problem phrases and search terms. Check each key and its applicable tasks in the [current capability reference](https://algspec.org/capabilities/latest/). Declare only claims established by the contract in `[capabilities]`. Omission means unknown. Add confirmed `[[relations]]` using the twelve 1.3+ kinds with exact `entry` IDs, reasons, conditions and citations. Randomized entries belong to the Randomized and Probabilistic Algorithms category and must fill the required `[randomness]` attributes (result correctness, randomness phase, runtime and space guarantees, failure detection and recovery, reproducibility and error configurability); deterministic entries omit the table. Prefer a link-only PATCH (e.g. `1.0.0` → `1.0.1`) when connecting an already published release; never edit old bytes.

   Use the [field rules for `format_url`](https://algspec.org/formats/latest/#field-spec-format-url) to check the header. Keep the exact edition URL in the TOML. The `latest` links follow the selected editions as they change.

2. Put the draft at `contrib/<id>-<version>.toml`. Keep the header identity equal to the filename. Do not add or edit files under `entries/` in a contribution pull request.
3. The offline validator scans `entries/` only. To check a draft locally, temporarily place a copy at `entries/<id>/<id>-<version>.toml`, run the validator from the repository root (after `pnpm install --frozen-lockfile`), then remove the temporary copy before committing:

   ```bash
   node validator/cli.js validate .
   ```

   Findings report file, path, expected and actual values. TOML syntax diagnostics include a source location where available.
4. Leave catalog changes to editors unless they have agreed otherwise. A newly added draft can remain undiscovered until an editor promotes the file to `entries/<id>/<id>-<version>.toml` and sets `preview_version` in `catalog/<id>.json`. Format 1.3 and 1.4 recommendations must select a `published` release without a withdrawal notice; legacy 1.2 `reviewed` and `reproduced` selections remain valid.
5. Open a pull request. Editors review and process accepted drafts into `entries/`. Validation checks run with read-only permissions and no deployment credentials. A preview artifact is never promoted to production merely because it passed review.

## Authoring tips

- One TOML file describes one reusable method or one closely coupled family. Keep incompatible guarantees in separate entries.
- Make the contract and method self-contained. A cited paper cannot substitute for a missing essential step.
- Every operation needs at least one check other than `review` or `benchmark` and one `[[performance]]` scenario. Each measured or published scenario requires observations; judgment scenarios forbid numeric observations. Analytical estimates must not be labeled measured.
- Use fixture JSON strings for portable cases. Integer tokens outside ±9007199254740991 must be encoded as strings. Duplicate object keys are invalid.
- Keep `pitfalls` specific. Record actual implementation mistakes and how to avoid them.
- Search by title/alias in the website relationship picker, confirm the permanent ID, and preview the reverse label before proposing a connection. Prose mentions are suggestions only and never become links automatically. Unfamiliar task IDs remain provisional pending review; request a capability registration with a Boolean definition and applicable task IDs rather than repurposing an existing key.

## Reporting security or private material

Never put credentials, customer data, private source or embargoed security details in a public issue, pull request, TOML file, catalog notice or report draft. Use the contact route published by the editors for private coordination when one is available.

## Review and acknowledgement

Maintainers acknowledge receipt, assign an owner and label by type and status. The target for a first response is five business days. Workflow labels are separate from specification status. Credit uses a public name only with permission; private correspondence is not published and contributor counts are not invented.
