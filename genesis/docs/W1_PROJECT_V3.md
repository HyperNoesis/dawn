# W1 implementation notes: Project v3 foundation

This branch adds `js/ed/project-v3.js` as an additive foundation for the Project v3 contract. It provides a non-mutating v2-to-v3 normalizer and a separate IndexedDB service with project and asset stores, SHA-256 asset deduplication, project CRUD, persistent-storage request, and quota estimation.

The module is intentionally not wired into Editor Pro or Studio yet. Their current storage APIs and consumers have not been migrated or compatibility-tested in this environment. The existing `genesis-editor-pro` and `virtual-studio` databases remain untouched. That preserves user media and the current working screens, but means the W1 acceptance criteria are not yet complete: legacy-data migration, crash-safe migration checkpoints, same-asset handoff, one-writer/read-only multi-tab behavior, and application integration remain follow-up work.

Run the pure model test from `genesis/` with:

```sh
node tests/project_v3.test.js
```

The IndexedDB service also needs browser integration tests before consumers are switched over. Do not delete or rename either legacy database until copy-and-verify migration has shipped and been exercised for at least one release.
