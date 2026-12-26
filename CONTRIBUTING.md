# Contributing

Thank you for contributing to Simple Photo Editor (`lighteditor.github.io`).

## Prerequisites

- Node.js 22.12 or newer (or use the included [`.devcontainer/devcontainer.json`](.devcontainer/devcontainer.json))
- Google Chrome / Chromium (for optional Playwright browser verification)
- OpenSSL (for `node tests/headers.mjs`)

## Local Setup

```bash
npm ci
npm run dev
```

Open the local Vite URL printed in the terminal. Copy [`.env.example`](.env.example) to `.env` if you need to override `CHROME_CHANNEL` or `EDITOR_URL` for browser verification scripts.

## Project Structure

- `src/components/` — React UI components, dialogs, overlays, and `ErrorBoundary`
- `src/components/library/` — Modular library storage, toolbar, inspector, versions, and batch actions
- `src/store/` — Zustand state stores (`useEditorStore`, `useDevelop`, `useUiExtras`)
- `src/engine/` — Pure TypeScript image, color, geometry, backup, validation, logging, and LightCraft worker modules
- `src/data/` — Control definitions, looks, and presets derived from LightCraft v0.23.0
- `public/lightcraft/` — Pinned LightCraft 0.23.0 WebAssembly runtime, generated `wasm-bindgen` glue, worker, and upstream licenses
- `public/models/` — `@vladmandic/face-api` model weight files (the library JS itself is imported from npm)
- `scripts/` — Offline Node CLI (`cli.mjs`) and stdio MCP server (`mcp-server.mjs`)
- `tests/` — Node unit/model/regression tests (`*.test.ts`) plus Playwright/HTTPS verification scripts (`*.mjs`)

## Development Workflow

1. Keep changes focused and small; ship bug fixes and features together with tests covering them.
2. Do **not** commit compiled build output (`dist/`) or duplicate vendored npm libraries.
3. Follow strict TypeScript, ESLint, and Prettier formatting rules. Avoid inline styles so the production CSP (`style-src 'self'`) stays strict.
4. Before opening a pull request, run the checks enforced by CI:

```bash
npm run lint
npm run format:check
npm run typecheck
npm run test:coverage
npm run test:mutation
npm run build
node tests/headers.mjs
```

For full browser, render, accessibility (axe), and workflow checks, run:

```bash
npm run check
```

## Commits & Releases

- Use concise, imperative commit messages describing what changed and why.
- Release tags follow semantic versioning matching `package.json`.
- Update [`CHANGELOG.md`](CHANGELOG.md) when preparing notable changes.
