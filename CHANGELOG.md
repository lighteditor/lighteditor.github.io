# Changelog

Notable changes to this repository are documented below based on its git history.

## Unreleased

- Redesigned the landing page with scroll and entrance motion, a pause control, light and dark themes, a web app manifest and expanded FAQ markup.
- Added static and browser tests for the landing page (`tests/landing.test.ts`, `tests/landing.mjs`).

## 2026-12-27

- Added an editable sample, explicit session deletion and failure messages for browser storage.
- Preserved filter state, face labels and version history in library backups. Added selection backups and atomic restore with matching archive limits.
- Checked export capabilities before download and documented the 8-bit render pipeline.
- Separated the landing assets, added build-time notices and a production HTML content policy, and gated deployment on CI and a Pages browser test.

## Earlier changes

### Added
- React `ErrorBoundary` component and global `error` / `unhandledrejection` handlers wired to `src/engine/logger.ts`.
- Lightweight nginx `/healthz` endpoint for the Docker `HEALTHCHECK` probe.
- Unit tests covering `backup.ts` sanitization/manifest validation, `catalog.ts` search/sort operators, `location.ts` coordinate parsing, and `logger.ts` console output.
- GitHub Pages deployment workflow (`.github/workflows/pages.yml`) so `main` holds source code instead of compiled build output.
- `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, and expanded architecture documentation in `README.md`.

### Changed
- Removed the duplicate vendored `public/models/face-api.esm.js` bundle and switched `src/engine/people.ts` to dynamically `import('@vladmandic/face-api')` from npm as a lazy Vite chunk.
- Updated `tests/headers.mjs` and `tests/browser.mjs` to validate the dynamically bundled `face-api` chunk.

### Fixed
- Collapsed consecutive dots in `buildSafeBackupPath` so sanitized backup paths cannot contain `..` and fail round-trip manifest validation.

## 1.0.0 — 2026-12-24

### Added
- `crypto.randomUUID` fallback in `src/engine/validate.ts` for non-secure HTTP origins.
- ESLint, Prettier, GitHub Actions CI (`.github/workflows/ci.yml`), and Dependabot (`.github/dependabot.yml`).
- `Dockerfile`, `docker-compose.yml`, nginx WASM/Brotli configuration, `.devcontainer/devcontainer.json`, and `.env.example`.
- Structured client logger (`src/engine/logger.ts`) and input validation helpers (`src/engine/validate.ts`) with tests.
- Expanded unit test coverage for geometry, catalog, presets, store, shaders, and persistence.

### Changed
- Split monolithic modules (`Library.tsx`, `CanvasStage.tsx`, `RightPanel.tsx`, `useEditorStore.ts`, `DevelopPanel.tsx`, `Local.tsx`, `colorOutput.ts`, `renderer.ts`, `collection.ts`) into focused, maintainable modules under 500 LOC.

## Earlier History — 2026-12-21

- Integrated LightCraft 0.23.0 WebAssembly worker, React editing surface, local IndexedDB library, export encoders, and verification suites.
- Added HDR gain-map/PQ/HLG/JXL, PDF ICC embedding, multi-row panorama stitching, offline tile maps, face boxes, and code splitting.
- Added high-bit-depth TIFF/DNG/HDR export, panorama warp, offline geocoding, print layouts, AV1 slideshow export, watched folders, JSONL command registry, Node CLI (`scripts/cli.mjs`), and stdio MCP server (`scripts/mcp-server.mjs`).
- Added XMP/multi-preset import, HDR alignment/deghosting, library backup/restore ZIP, and 19 QA/formal verification regression fixes.
- Hardened backup ZIP/XML guards, dialog focus trapping, download sanitization, CSP headers, and CI verification scripts.
