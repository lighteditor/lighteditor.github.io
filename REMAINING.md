# Remaining work

This checklist tracks known gaps in the browser editor against the LightCraft 0.23.0 and Lightroom Android references. Keep tools in the existing editor and use the same history, preview and export pipeline. This is a working backlog, not a complete feature-by-feature audit.

## Release checks

- [x] Serve the landing page at / and the editor at /editor/ on GitHub Pages. See [operations](docs/operations.md).
- [ ] Use a configurable host for full response headers and Brotli negotiation if required. Pages supports the HTML policy and serves the engine with gzip.
- [x] Run the full Chrome and Node suite, plus a test of the Pages artifact at phone and desktop widths. Measure real-user startup and first RAW processing separately.
- [ ] Verify redistribution rights for catalogue material, face model weights and bundled third-party assets.

## Editing and output

- [ ] Compare the remaining LightCraft and Lightroom features against a versioned checklist. Distinguish native-only features from browser features and document unsupported controls.
- [x] Expose TIFF 16, float TIFF, linear DNG, Radiance HDR and gain-map JPEG from an 8-bit source. Check browser encoder support for WebP, AVIF and JPEG XL before export. Remaining work includes a native high-bit-depth pipeline and independent display and decoder validation.
- [x] Add automatic bracket alignment, EXIF exposure metadata handling (`ExposureTime`/`FNumber`/`ISO`/`ExposureBiasValue`) and optional motion deghosting in HDR merge. Remaining: test uneven exposure spacing and real handheld moving subjects.
- [x] Extend panorama stitching beyond level left-to-right sweeps: supports bidirectional horizontal sweeps, vertical-row fallback, overlap exposure-gain matching, smooth ramp blending, `Planar`/`Cylindrical`/`Spherical`/`Perspective` projections, boundary warp, and inscribed auto-crop. Remaining: arbitrary multi-row grids.
- [ ] Add model-based subject and sky segmentation (`SAM 3`) and Bayer AI denoising (`RawNIND`). These require multi-hundred-MB external weights and licensing review before bundling or fetching.
- [x] Extend XMP and LightCraft preset interchange: expanded XMP field coverage (vignette, perspective, calibration, split toning/grading, parametric curves, PV2012 tone curves, B&W mixer, flags), multi-preset `.lcpreset`/JSON picker, and unsupported-key reporting before applying.
- [ ] Check the 111 captured recipes for missing values. Obtain reference pairs to validate the 98 interpretations and investigate the 17 reference-only demos.

## Library and desktop workflows

- [x] Add an offline interactive coordinate map (`Places.tsx`) plotting saved library pins, 25 km radius indicator, click-to-set coordinates, built-in offline reverse geocoding (~100 world cities), and optional local GeoNames TSV import (`cities*.txt`) without external network requests (keeps `default-src 'none'` CSP intact). Remaining: tile basemaps if desired.
- [x] Extend face matching with batch tagging across reviewed matches and transitive descriptor clustering (`clusterFaces` / `faceSimilarity`). Remaining: per-face bounding-box tagging and accuracy evaluation on consented datasets.
- [x] Add library backup (`photo-library-backup-YYYY-MM-DD.zip`), validated restore with path-traversal protection and duplicate skipping, explicit storage-quota error messages, and non-destructive legacy embedded LightCraft database scanning.
- [x] Add browser-supported Print module layouts (`a4`, `letter`, `a3`, `a5`, `4x6`, `5x7`, `8x10`, portrait/landscape, `contact`, `picturePackage` 1+2+4, `single`, fit/fill, header title, page numbers), `AV1`/`VP9`/`VP8` WebM slideshow video export (`MediaRecorder` + `captureStream`), read-only Chromium watched folders (`File System Access API`), in-app JSONL command console (`CommandPalette`), zero-new-dep Node CLI (`scripts/cli.mjs`), and stdio JSON-RPC 2.0 MCP server (`scripts/mcp-server.mjs`). Remaining (native desktop only): macOS menu bar app, OS background file daemons, and native `wgpu` GPU compute binary.

## Verification and performance

- [ ] Test Safari, Firefox, physical phones and tablets, keyboard-only operation and screen readers. Automated accessibility checks covered five Chrome views.
- [ ] Compare rendered pixels against approved reference images for every control and profile. Worker acceptance and output dimensions alone do not establish visual accuracy.
- [ ] Expand the camera fixture set beyond synthetic DNG and TIFF. Include real RAW files, embedded lens profiles, EXIF orientation, transparency and high-resolution memory limits.
- [ ] Profile slider latency, large libraries, face scans and batch exports. Reduce the remaining throttled mobile startup tasks over 50 ms.
- [x] Add failure and unit tests (`tests/extra.test.ts`) for aborted/obsolete worker jobs, backup manifest traversal rejection, quota error detection, multi-preset/XMP unsupported key reporting, HDR alignment/deghosting, panorama seam gain clamping, and face clustering. Remaining: simulated worker crash injection and save-conflict UI tests.

## Reproduce the baseline

Run `npm ci` and `npm run check`. See [the local verification report](VERIFICATION.md) for measured results and test limits.
