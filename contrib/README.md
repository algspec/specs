# Contribution staging

`contrib/` holds new and updated algorithm specification TOML files awaiting editorial processing. It is a staging area, not part of the canonical collection: files here are not validated, exported to the website snapshot, published or protected by the published-byte inventory.

Place each draft at `contrib/<id>-<version>.toml`, with the `[spec]` identity matching the filename. New revisions use a new version filename and leave the published release under `entries/` untouched. Follow the authoring steps in [`../templates/README.md`](../templates/README.md) and [`../CONTRIBUTING.md`](../CONTRIBUTING.md).

An editor reviews the draft and, if accepted, promotes it to `entries/<id>/<id>-<version>.toml`. Only files under `entries/` are validated by the offline validator and shipped by the website. Catalog records in `catalog/` are updated separately by editors.
