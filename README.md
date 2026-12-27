# Simple Photo Editor

[Live editor](https://lighteditor.github.io/editor/) · [Try the sample](https://lighteditor.github.io/editor/?demo=coffee) · [Build, release and migration guide](docs/operations.md)

This repository contains both the public landing page and the editor deployed at `/editor/`. Run `npm run test:pages` after installing dependencies to build and test both together. The deployment directory is `dist/pages/`.

[Remaining work](REMAINING.md) · [Verification report](VERIFICATION.md) · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

Simple Photo Editor is a **client-side static web application** (React 19, TypeScript, Vite, WebGL, and the LightCraft 0.23.0 WebAssembly worker). There is **no backend server**; photos, edits, versions, and library metadata stay in the user's browser.

Install with `npm ci`, run `npm run dev` and open the Vite address. For a production build, use `npm run build` and `npm run preview`. Serve `dist` at the web root over HTTPS or localhost. The server must serve `.wasm` as `application/wasm`. Keep the LightCraft worker files, snippets, licences and notices together.

## Architecture

```mermaid
flowchart LR
  UI["React UI (src/components)"] --> Store["Zustand Stores (src/store)"]
  UI --> Boundary["ErrorBoundary & ToastStack"]
  Store --> Engine["Pure Engine Modules (src/engine)"]
  Engine --> Worker["LightCraft WASM Worker (public/lightcraft)"]
  Engine --> IDB["Browser IndexedDB (Library & Temp Originals)"]
  Engine --> Face["@vladmandic/face-api (Lazy Chunk + public/models weights)"]
  Engine --> Export["Encoders (JPEG/PNG/WebP/TIFF/PSD/DNG/HDR/PDF/ZIP)"]
  CLI["Node CLI & MCP Server (scripts/)"] --> Engine
```

- **UI layer (`src/components/`, `src/components/library/`)**: React modules covering the develop panels, crop/text overlays, library inspector, batch bar, command palette, and export dialog, wrapped in `ErrorBoundary` with global error logging via `src/engine/logger.ts`.
- **State (`src/store/`)**: Single non-destructive edit history and UI state managed with Zustand.
- **Engine (`src/engine/`)**: Typed image processing, color management, geometry, EXIF/GPS catalog search, backup ZIP validation, input validation (`validate.ts`), structured logging (`logger.ts`), and lazy integrations.
- **LightCraft WASM (`public/lightcraft/`)**: Pinned LightCraft 0.23.0 WebAssembly binary and generated `wasm-bindgen` glue code (`lightcraft_web.js`) run inside a Web Worker; upstream Rust source is linked under **Attribution** below.
- **Face recognition (`src/engine/people.ts`)**: Imports `@vladmandic/face-api` dynamically from npm so Vite emits a lazy-loaded chunk; only the model weight manifests and `.bin` files live in `public/models/`.
- **Offline automation (`scripts/`)**: `node scripts/cli.mjs` exposes offline CLI subcommands, and `node scripts/mcp-server.mjs` exposes a stdio MCP JSON-RPC server reusing the pure engine modules.

### Reproducible setup (Docker / Dev Container)

- **Docker production server:** `docker compose up --build` serves the built app at `http://localhost:8080` using [`Dockerfile`](Dockerfile) and [`docker/nginx.conf`](docker/nginx.conf) (with `application/wasm`, Brotli `.wasm.br` negotiation, cache headers, security headers, and a `/healthz` container health-check endpoint). Enable the commented HSTS line in `docker/nginx.conf` only behind HTTPS where all subdomains support TLS.
- **Docker dev server:** `docker compose --profile dev up dev` starts Vite on `http://localhost:5173`.
- **Dev Container:** Open the repository in VS Code / Codespaces to use [`.devcontainer/devcontainer.json`](.devcontainer/devcontainer.json) (Node 22, automatic `npm ci`, ESLint + Prettier extensions, forwarded ports `5173` and `4173`).
- **Environment variables:** Copy [`.env.example`](.env.example) if you need to override `VITE_BASE`, `CHROME_CHANNEL`, `EDITOR_URL`, `PAGES_URL`, or `GITHUB_SHA` for builds, browser verification, or release smoke scripts.

## One editing surface

The left rail chooses the inspector. On mobile, swipe along the bottom tool list. The app uses a React canvas and a single edit history. LightCraft's WebAssembly render worker reads an original from a temporary IndexedDB entry and returns pixels directly. The LightCraft application, iframe and inter-editor transfers are gone. The engine is loaded when needed and can take several seconds on first use.

- Open a photo or drag it over the canvas. Camera formats depend on the decoder and camera model. Keep original files.
- Adjust provides quick controls. Tone has editable master/RGB curves, light controls, SDR rendition of HDR adjustments, film negatives and 41 LightCraft presets.
- Color has 22 profiles, white balance, HSL, grading wheels, point color, monochrome, calibration and channel mixing. Detail has sharpening, noise reduction, vignette, grain and focus blur. Optics adjusts distortion, fringes and perspective. Embedded profiles require matching lens data.
- Masks supports brush, linear, radial, color and luminance ranges plus estimated sky, subject and background. Combine using Add, Subtract and Intersect. A new mask starts at +0.35 EV to make its effect visible. Retouch offers heal, clone, remove, fill and eye corrections. Clone requires a source click.
- Crop changes commit on Apply. Filters applies a look over the developed photo. The eye or backslash shows the original. Split view lets you drag a comparison divider.
- Versions saves named snapshots in the local library. Use Copy and Paste settings for the tone, filter and local edits. Editor JSON presets include adjustments, LightCraft settings and filter. LightCraft preset exchange covers the worker settings. Select the entry to use when importing a multi-preset file. XMP reads a subset of basic, HSL and effect controls.
- Library stores imported photos in browser storage. Use Save current to update a library entry. Back up the library or selected photos in ZIPs up to 512 MiB and 4,999 photos each. Select thumbnails to rate or label files, and check boxes to compare up to four, sync settings, export zipped PNGs, make a PDF contact sheet, blend aligned exposures or stitch 2–10 overlapping horizontal views. For panoramas, use matching dimensions, comparable exposure and left-to-right sort order. The slideshow displays the filtered set.
- Export supports JPEG, PNG, TIFF and flat PSD, with WebP, AVIF and JPEG XL where the browser can encode them. Single-photo HDR, gain-map JPEG, linear DNG and higher-precision TIFF use an 8-bit rendered source. Optional watermarks are added on export. JPEG and WebP can target a file size. Browser storage can be evicted. Export your work before clearing site data.

## Library and preview tools

- The histogram switches between luminance and RGB on desktop. Blacks marks pure black and Highlights marks any channel at 255. These overlays never enter the exported photo.
- Use the arrow keys to browse, 0–5 to rate, P / X / U for pick, reject and unflag, and 6–9 for red, yellow, green and blue labels. Use a slash in an album name to create parent views. Recently deleted retains files and versions until restored or permanently removed. Clearing browser data removes the library.
- Combine search fields such as `rating:>3 flag:pick camera:canon iso:>=800 person:"Jane Doe" date:2026-04 keyword:mountains label:red`. New imports read available camera, lens, ISO and capture date locally. Date falls back to file modification time. Shuffle uses stable random library IDs.
- People compares faces in the current photo against visible library photos only when requested. It selects possible matches for review. Tags are per photo. Results can be wrong. Vectors are temporary, and names entered manually stay in local browser storage. The local CPU model and weights are from @vladmandic/face-api. See public/models/LICENSE. This operation can be slow with large collections.
- Location reads EXIF GPS on request or accepts decimal coordinates. Save the point, then filter to entries within 25 km. Coordinates stay in this browser library. The source file is unchanged.
- Select paper size and layout next to Contact sheet for A4 or Letter PDFs with one photo per page or grids. Playback offers shuffle and timing controls.
- Export HDR combines 2–9 registered, equally spaced exposures of a static scene. Set the EV interval before export. Frames are sorted by mean brightness. The merger approximates radiance from linearized 8-bit sRGB renders and writes Radiance RGBE scanlines up to 4096 pixels on the long edge. Check the result in an HDR viewer. Scene motion, clipping, camera tone mapping and variable lighting affect accuracy.

## Verification and hosting

Use Node 22.12 or newer, Chrome and OpenSSL. Run `npm ci` before starting. For release checks, install the two additional Playwright engines with `npx playwright install --with-deps firefox webkit`.

Run `npm run test:watch` during development. To enable the repository's Git hooks in a fresh clone, run `git config --local core.hooksPath .githooks` after checking for existing hooks. Pre-commit runs lint, formatting, TypeScript and unit tests. Pre-push runs the dependency audit, production build, headers, rendering and Pages smoke tests. These hooks check the working tree. GitHub separately checks the committed revision in a clean checkout.

- `npm run lint` / `npm run format:check` — ESLint and Prettier enforcement.
- `npm run typecheck` — strict TypeScript check (`tsc -b --noEmit`).
- `npm test` / `npm run test:coverage` — Node unit, binary, model, CLI, and MCP tests (with built-in coverage report).
- `npm run test:mutation` — runs deliberate fault injection against `tests/math.test.ts`.
- `npm run check` — editor checks including lint, format check, typecheck, unit tests, mutation tests, production build, local TLS/Brotli header verification, render checks, browser/axe/CSP checks, and end-to-end workflow tests.
- `npm run test:release` builds the Pages site, tests its routes, checks internal links and licence notices, and exercises Chrome, Firefox and WebKit at desktop and phone widths. Chrome checks all export options, including disabled encoders. Pixel and layout checks use a generated image. WebKit coverage does not replace testing Safari on Apple devices.
- `npm run check:release` runs the audit, editor checks and release tests. The landing and editor HTML limits are 48 and 10 KiB. Initial editor JavaScript has a 420 KiB uncompressed budget and each landing screenshot has a 128 KiB budget. These size checks do not measure real-user latency.
- The licence check flags new licence types and missing notices. Commercial distribution still requires a review of ownership, permissions, photographs and the preset catalogue.

Pull requests and Pages releases use the same [verification workflow](.github/workflows/ci.yml). CI fails on lint warnings, high or critical dependency advisories, failed tests or missing browser engines. Only a successful run on `main` can upload the tested `dist/pages` directory. The [Pages workflow](.github/workflows/pages.yml) requires that successful job for automatic and manual deployments. Only the deploy job receives Pages write access. Dependabot checks npm and GitHub Actions weekly.

After deployment, the live smoke check verifies the commit in `/revision.txt`, landing page, editor entry script and sample. A failed live check marks the run red after publication. To roll back, identify the last successful run, revert the offending change on a branch and merge the tested revert to `main`. Confirm the new revision and smoke check. Do not publish an untested rebuild.

GitHub Pages deployment is automated via `.github/workflows/pages.yml`, which builds `dist/pages/` from source on pushes to `main` and deploys it with `actions/deploy-pages` (no compiled build artifacts need to be committed to `main`). Note that GitHub Pages does not apply `_headers`; use Docker/nginx or a host that honors `_headers` when enforcing custom CSP/COOP/CORP headers on all responses.

Use `npm run preview` after building, then `node tests/measure.mjs` in a second terminal for desktop and throttled mobile traces. Set `EDITOR_URL` (see [`.env.example`](.env.example)) to override the preview address.

Production preview and dist/_headers define the security policies. Configure your host to honor those rules on all responses, serve the .wasm.br variant to Brotli clients with application/wasm, Content-Encoding br and Vary Accept-Encoding, and revalidate unversioned worker assets. The development server allows inline styles for Vite. The production policy disallows inline scripts and styles. Only enable the one-year HSTS setting on domains where all subdomains support HTTPS. No preload registration is included. Verify the public responses after deployment. Vite preview is for local verification.

## Scope

This is an independent browser integration, not the entire LightCraft desktop application. Native filesystem workflows, desktop AI segmentation and denoising models, online map services, hardware soft proofing, HDR display and native high-bit-depth RAW export are not implemented. Panorama uses image registration and seam blending. The HDR merger supports optional alignment and deghosting. Previews use smaller buffers. CPU fallback, local contrast, grain, alpha edges and fine detail can differ at export resolution. Large originals may exceed browser storage or WASM memory. The editor caps export resolution and may estimate dimensions for camera containers that lack readable TIFF dimensions. Earlier embedded LightCraft libraries are not migrated or deleted.

The supplied @ayitsphotography catalogue has 111 captured numerical recipes, many incomplete, and 98 panel-only entries with separately authored interpretations. The 17 demos remain reference material. No before/after screenshot pairs were supplied.

## Attribution

LightCraft 0.23.0 (ArtCraft Team and LightCraft contributors) is used under MIT. See public/lightcraft/LICENSE-MIT, NOTICE and bundled font licences. The worker, glue and WASM are from the official lightcraft-web-0.23.0.zip release (SHA-256 faacfa9880e271130ddb2fa7f732a0fa5c9a10ce9cabe1b9aa8b193b4e60ed27). src/data/controls.json and looks.json are derived from the v0.23.0 controls and presets. See https://github.com/storytold/lightcraft/tree/v0.23.0 for source.
