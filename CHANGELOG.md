# Changelog

## 0.1.1 — 2026-12-09

- **The repository moved** to the [openworld-format](https://github.com/openworld-format) organisation on GitHub. The old address redirects. Nothing else changes.

## 0.1.0 — 2026-12-09

- First version, taken out of the spec's reference linter (`scripts/check.mjs`): the JSON Schemas and the rules of SPEC §15 for OpenWorld Format 0.7, on an `.owf` file or a YAML folder. A command (`openworld-validator`) and a library (`validate`, `validateFile`, and `validateFolder`, `validateOwf` for Node). Schema errors now name the object and the attribute.
