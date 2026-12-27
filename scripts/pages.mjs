import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'vite';

// Keep the same two entry points for local checks and the public Pages artifact.
const out = 'dist/pages';
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync('landing', out, { recursive: true });
await build({ base: '/editor/', build: { outDir: out + '/editor' } });
for (const name of ['_headers', 'robots.txt', 'lightcraft/lightcraft_web_bg.wasm.br']) {
  rmSync(out + '/editor/' + name, { force: true });
}
writeFileSync(out + '/.nojekyll', '');
