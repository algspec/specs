# AlgSpec authoring templates

`starter.toml` is intentionally incomplete and is labeled as a starter. It will not pass the validator until every required section is authored. `example.toml` is the complete, validated sliding argmax example from Appendix A of the 1.3 standard.

## References for new releases

- Look up fields in the [current format reference](https://algspec.org/formats/latest/) or download the [full standard](https://algspec.org/formats/latest/Algorithm-Specification.md).
- Check the [current capability reference](https://algspec.org/capabilities/latest/) for key definitions and applicable tasks. The [Markdown guide](https://algspec.org/capabilities/latest/AlgSpec-Capabilities.md) includes examples. Tools can read the [JSON registry](https://algspec.org/capabilities/latest/capabilities.json).
- Keep the numbered URL matching `spec.format` in [`spec.format_url`](https://algspec.org/formats/latest/#field-spec-format-url). Save the versioned download URLs when you need to reproduce a check.

## Authoring sequence

1. Choose the permanent algorithm ID and intended release version once. Use the established algorithm name spelled out in lowercase with hyphens and meaningful semantic qualifiers, at most 64 characters total; keep common abbreviations in `classification.aliases`. Reuse a published ID for later releases and preserve published IDs, including legacy acronyms. The release filename is `<id>-<version>.toml`, and `spec.canonical_url` is `https://algspec.org/specs/<id>-<version>.toml`.
2. Copy `starter.toml` to `<id>-<version>.toml`. Keep the header fields identical to the filename.
3. Fill every required field. The validator is offline: it never executes the method or fetches a URL.
4. The validator scans `entries/` only. To check a draft locally, temporarily place a copy at `entries/<id>/<id>-<version>.toml`, run the validator from a specs checkout (after `pnpm install --frozen-lockfile`), then remove the temporary copy:

   ```bash
   node validator/cli.js validate .
   ```

   Findings include file, line, field path, expected and actual values where available.
5. Put the finished draft at `contrib/<id>-<version>.toml` for editorial processing. For a new revision, use a new version filename and leave earlier releases byte-identical. An editor promotes accepted drafts to `entries/<id>/<id>-<version>.toml` and updates `catalog/<id>.json` separately.
6. Submit a pull request. Automated checks validate the canonical collection under `entries/`. A passing draft is not a license or evidence review; editorial review is separate.

## License and review

New contributions use `CC0-1.0` under the starter policy unless an editor approves another eligible license. Contributors confirm they have the right to submit the material and identify what they independently checked. In format 1.3, `draft` means ready to use while awaiting completion of AI testing, `published` applies after AI testing, and both review dates may remain blank. A recommended format 1.3 release must be `published` and have no withdrawal notice; legacy 1.2 releases keep their `reviewed`/`reproduced` rules.
