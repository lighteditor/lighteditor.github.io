# Running Simple Photo Editor

[Public site](https://lighteditor.github.io/) · [Editor](https://lighteditor.github.io/editor/) · [Sample session](https://lighteditor.github.io/editor/?demo=coffee)

## Build and release

Use a clean checkout of [the deployment repository](https://github.com/lighteditor/lighteditor.github.io), Node 22.12 or newer, npm, Google Chrome and OpenSSL. No application API key, database server or billing service is required.

```sh
npm ci
npm audit --audit-level=high
npm run check
npm run test:pages
```

Run these commands in order. The ordinary production build replaces `dist/` with the standalone editor. The Pages command assembles both entry points under `dist/pages/` and exercises the combined site in Chrome. To preview it, run `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist/pages`. The Docker image serves the standalone editor.

A push to main runs the reusable CI checks and then tests the actual Pages artifact before uploading it. Pull requests run checks without deploying. In the repository settings keep Pages set to GitHub Actions. Inspect the Actions run and compare its commit to main. Check the published origin using a new browser profile.

```sh
PAGES_URL=https://lighteditor.github.io node tests/pages.mjs
```

The test uses new browser contexts, manipulates the bundled coffee sample, and checks an actual PNG download. It never needs a customer's photo. Also check a supported RAW file, the local library and a ZIP restore in a fresh profile. Verify that /editor/lightcraft/lightcraft_web_bg.wasm returns application/wasm. The engine is large and loaded on demand. Confirm transfer sizes in the browser when changing hosts.

If a release fails before deployment, inspect the failing job. For a live regression, revert the offending commit in Git, pass the same checks and deploy the revert. Keep the prior release available while checking backwards compatibility. Never ask a user to clear site data as the first recovery step.

## Moving to a different origin

1. Record the deployed revision, site hostname, repository ownership, Pages environment and asset inventory. A repository transfer does not redirect the Pages site. See [GitHub repository transfers](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository).
2. Deploy the contents of `dist/pages/` at the new HTTPS origin with the same paths. Update canonical links, social metadata, structured data, robots, sitemap, llms.txt and repository links. Use a host supporting response headers if frame restrictions or cross-origin isolation are required. GitHub Pages ignores the editor’s generated `_headers` file.
3. Before moving users, keep the previous site online and provide a migration window. Browser data is tied to its origin. In the old editor, export final images and choose **Library → Save current**. Then use **Backup library** or **Back up selection**. Each ZIP has a limit of 512 MiB and 4,999 photos. The full backup includes recently deleted items, original files, GPS and personal labels when present. Store it privately.
4. In the new origin choose **Library → Restore backup**. Existing IDs are skipped. Check photo counts, versions, filters and exported pixels before retiring the previous origin. Reinstall any custom fonts needed for text. Fonts, browser preferences, saved presets and in-progress history are separate from library ZIPs. Keep original files.
5. Use an approved commercial host before offering a paid service. Review [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and budget for WASM bandwidth. Do not share personal account passwords.

## Data and assets

- Photos, library entries, versions and custom fonts use IndexedDB. Preferences use browser storage. The editor has one autosaved session per origin and browser profile. Simultaneous tabs can replace that session. Use a single editing tab and save versions explicitly.
- Close photo asks for confirmation before clearing the session. It leaves original files and library copies in place. Remove unwanted library entries and empty Recently deleted separately.
- The static host receives ordinary network requests. This repository includes no analytics, subscription service, customer accounts or remotely stored photo collection.
- The production build generates `third-party.txt` for runtime dependencies. Preserve the LightCraft NOTICE, MIT and Apache files, font licences and model licence. The model binaries and manifests can be compared against the locked @vladmandic/face-api package under its model directory.
- The landing assets use the coffee, cat and camera photos credited in the footer. Preserve source and permission records separately. The filter catalogue references external tutorials. See [catalogue audit](catalogue-audit.md) for incomplete settings and interpretations. Reel play counts refer to external posts.
- Third-party licences apply to their respective components. There is no blanket open-source licence for the application's original code in this repository. Confirm permission for redistribution separately.
