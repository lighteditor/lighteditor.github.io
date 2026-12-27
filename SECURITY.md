# Security Policy

## Architecture & Threat Model

Simple Photo Editor is a **client-side static web application** with no backend server. Imported photos, library metadata, edits, and face tags remain in local browser storage (IndexedDB). External network calls are blocked by the production Content Security Policy (`connect-src 'self'`).

Key safeguards built into the repository:

- **Strict CSP & security headers** defined in [`vite.config.ts`](vite.config.ts) (emitted to `dist/_headers`) and [`docker/security-headers.conf`](docker/security-headers.conf):
  - `default-src 'none'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'`
  - `script-src 'self' 'wasm-unsafe-eval'`, `style-src 'self'` (no inline scripts or styles in production)
  - `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `COOP: same-origin`, `CORP: same-origin`
  - **Note on hosting:** GitHub Pages does not process `_headers`. The built HTML includes a CSP meta tag excluding the header-only frame-ancestors directive. Hosts that enforce custom response headers (Docker/nginx, Cloudflare Pages, Netlify) should serve the rules above on every response.
- **Input & archive guards:** `src/engine/validate.ts`, `src/engine/backup.ts`, `src/engine/commandRegistry.ts`, and `src/engine/presetFiles.ts` guard against prototype-pollution keys, XXE/DOCTYPE/oversized XMP payloads, ZIP bomb limits, entry count caps, and path traversal (`..` / non-`files/` paths).
- **Automated dependency checks:** CI runs `npm audit --audit-level=high` on every push and pull request, and [`.github/dependabot.yml`](.github/dependabot.yml) schedules weekly npm and GitHub Actions update checks.
- **Pinned runtime integrity:** The LightCraft 0.23.0 WASM runtime and glue in `public/lightcraft/` match the official release archive SHA-256 documented in [`README.md`](README.md).

## Reporting a Vulnerability

Please report security issues privately through GitHub Security Advisories on this repository rather than opening a public issue. Include reproduction steps, the affected file or commit, and any relevant browser/host configuration.
