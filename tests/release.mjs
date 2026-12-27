import assert from 'node:assert/strict';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';
import { preview } from 'vite';
import { checkExports, fixture } from './release-exports.mjs';

const root = 'dist/pages';
const reviewedLicenses = new Set([
  'MIT',
  'ISC',
  'OFL-1.1',
  'MIT AND Zlib',
  '(MIT AND Zlib)',
  '(MPL-2.0 OR Apache-2.0)',
  'MIT OR SEE LICENSE IN FEEL-FREE.md',
]);
const read = (path) => readFile(root + path, 'utf8');
const home = await read('/index.html');
const editor = await read('/editor/index.html');
const notices = await read('/editor/third-party.txt');
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
for (const [path, pkg] of Object.entries(lock.packages)) {
  if (!path || pkg.dev || pkg.optional) continue;
  const name = path.split('node_modules/').at(-1);
  assert.ok(
    reviewedLicenses.has(pkg.license),
    'Review changed licence for ' + name + ': ' + pkg.license,
  );
  assert.ok(
    pkg.license && notices.includes(name + ' ' + pkg.version + '\n'),
    'Missing licence: ' + name,
  );
}
for (const file of [
  '/editor/lightcraft/NOTICE',
  '/editor/lightcraft/LICENSE-MIT',
  '/editor/lightcraft/OFL-Inter.txt',
  '/editor/models/LICENSE',
]) {
  assert.ok((await read(file)).length > 500, file);
}
assert.match(home, /Rachel Michetti/);
assert.match(home, /8-bit render/);
assert.match(notices, /@ayitsphotography/);
const catalog = JSON.parse(await readFile('src/data/presets.json', 'utf8'));
assert.equal(new Set(catalog.tier1.map((x) => x.id)).size, catalog.tier1.length);
for (const match of (home + ' ' + editor).matchAll(/(\d+)\s+(?:filters|colour-grading looks)/g)) {
  assert.equal(Number(match[1]), catalog.tier1.length, 'Stale filter count');
}
for (const [html, limit] of [
  [home, 48],
  [editor, 10],
]) {
  assert.ok(Buffer.byteLength(html) <= limit * 1024, 'HTML budget exceeded');
  for (const [, href] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (href.startsWith('#')) assert.ok(html.includes('id="' + href.slice(1) + '"'), href);
    else if (href.startsWith('/')) {
      const path = href.split('?')[0];
      assert.ok(
        (await stat(root + path + (path.endsWith('/') ? 'index.html' : ''))).isFile(),
        path,
      );
    }
  }
}
for (const [, file] of home.matchAll(/src="(\/media\/[^"]+)"/g))
  assert.ok((await stat(root + file)).size < 128 * 1024, file);
const scripts = Array.from(editor.matchAll(/(?:src|href)="([^"]+\.js)"/g), (m) => m[1]);
assert.ok(scripts.length);
const sizes = await Promise.all(scripts.map(async (path) => (await stat(root + path)).size));
assert.ok(sizes.reduce((a, b) => a + b, 0) < 420 * 1024, 'Initial JavaScript exceeded 420 KiB');
console.log('Notices, landing claims, internal links and asset budgets passed');

const server = await preview({
  configFile: false,
  appType: 'mpa',
  build: { outDir: root },
  preview: { host: '127.0.0.1', port: 0 },
});
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
await mkdir('test-results', { recursive: true });
async function journey(browser, engine, width) {
  const context = await browser.newContext({
    viewport: { width, height: 820 },
    serviceWorkers: 'block',
    hasTouch: width < 500,
  });
  const issues = [];
  context.on('request', (r) => {
    if (!/^https?:/.test(r.url())) return;
    const url = new URL(r.url());
    if (
      url.origin !== origin ||
      r.method() !== 'GET' ||
      r.postData() ||
      url.search ||
      /private-fixture/.test(decodeURIComponent(r.url()))
    )
      issues.push('Unexpected request ' + r.method() + ' ' + r.url());
  });
  context.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + r.url());
  });
  context.on('weberror', (e) => issues.push(e.error().message));
  const p = await context.newPage();
  p.setDefaultTimeout(20000);
  p.on('websocket', () => issues.push('Unexpected WebSocket'));
  const button = (name) => p.getByRole('button', { name, exact: true });
  try {
    console.log(engine, width, 'opening editor');
    if (engine === 'chrome') {
      await p.addInitScript({ path: 'node_modules/axe-core/axe.min.js' });
      await p.goto(origin + '/');
      // Audit the settled page, not a frame of the entrance animation.
      await p.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished),
        ),
      );
      const violations = await p.evaluate(async () =>
        (await window.axe.run()).violations.map((v) => [v.id, v.nodes[0].target]),
      );
      assert.deepEqual(violations, []);
    }
    await p.goto(origin + '/editor/');
    await p.locator('.empty-state').waitFor();
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    const file = await fixture(p);
    await p.getByLabel('Choose a photo').setInputFiles(file);
    await p.locator('.photo-stage>canvas').first().waitFor();
    await button('Adjust').click();
    const slider = p.getByRole('slider', { name: 'Exposure', exact: true });
    await slider.press('Shift+ArrowRight');
    assert.equal(await slider.inputValue(), '10');
    // Layout guardrails stay stable across platform fonts and native controls.
    for (const element of [slider, button('Export'), p.locator('.photo-stage>canvas').first()]) {
      const box = await element.boundingBox();
      assert.ok(
        box &&
          box.width > 0 &&
          box.height > 0 &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= width + 1 &&
          box.y + box.height <= 821,
        'Clipped element ' + element + ' ' + JSON.stringify(box),
      );
    }
    await p.screenshot({ path: 'test-results/' + engine + '-' + width + '.png' });
    if (engine === 'chrome' && width > 500) await checkExports(p);
    else {
      await button('Export').click();
      await button('PNG').click();
      const pending = p.waitForEvent('download');
      await p.locator('.modal-footer .btn-primary').click();
      const png = await readFile(await (await pending).path());
      assert.equal(png.readUInt32BE(16), 96);
      assert.equal(png.readUInt32BE(20), 64);
    }
    assert.deepEqual(issues, []);
    console.log(engine, width, 'edit and export passed');
  } finally {
    await context.close();
  }
}
async function recovery(browser) {
  const p = await browser.newPage();
  p.setDefaultTimeout(15000);
  await p.goto(origin + '/editor/');
  const open = p.getByLabel('Choose a photo');
  await open.setInputFiles(await fixture(p));
  await p.locator('.tool-row[aria-label="Adjust"]').click();
  await p.locator('#adj-exposure').press('Shift+ArrowRight');
  // Trigger the lifecycle event before the normal 500 ms debounce elapses.
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await p.waitForFunction(
    () =>
      new Promise((resolve) => {
        const r = indexedDB.open('simple-photo-editor-v1');
        r.onsuccess = () => {
          const db = r.result;
          const req = db.transaction('session').objectStore('session').get('current');
          req.onsuccess = () => {
            db.close();
            resolve(req.result?.editState.adjust.exposure === 10);
          };
        };
      }),
  );
  await p.reload();
  await p.locator('.photo-stage>canvas').first().waitFor();
  await p.locator('.tool-row[aria-label="Adjust"]').click();
  assert.equal(await p.locator('#adj-exposure').inputValue(), '10');
  await p.close();
  // Insert EXIF orientation 6 (rotate right) into a generated JPEG.
  const rotated = await browser.newPage();
  await rotated.goto(origin + '/editor/');
  const jpg = Buffer.from(
    await rotated.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 40;
      c.height = 24;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'red';
      ctx.fillRect(0, 0, 20, 24);
      ctx.fillStyle = 'blue';
      ctx.fillRect(20, 0, 20, 24);
      return c.toDataURL('image/jpeg', 1).split(',')[1];
    }),
    'base64',
  );
  const exif = Buffer.from(
    'ffe1002245786966000049492a0008000000010012010300010000000600000000000000',
    'hex',
  );
  await rotated
    .getByLabel('Choose a photo')
    .setInputFiles({
      name: 'orientation.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.concat([jpg.subarray(0, 2), exif, jpg.subarray(2)]),
    });
  await rotated.waitForFunction(() => {
    const c = document.querySelector('.photo-stage>canvas');
    if (c?.width !== 24 || c.height !== 40) return false;
    const ctx = c.getContext('2d');
    return (
      ctx.getImageData(12, 4, 1, 1).data[0] > 220 && ctx.getImageData(12, 36, 1, 1).data[2] > 220
    );
  });
  await rotated.close();
  const raw = await browser.newPage();
  await raw.goto(origin + '/editor/');
  await raw.route(
    '**/lightcraft/worker.js',
    (route) =>
      route.fulfill({
        contentType: 'application/javascript',
        body: 'throw Error("Test worker stopped")',
      }),
    { times: 1 },
  );
  const input = raw.getByLabel('Choose a photo');
  await input.setInputFiles('tests/sensor.dng');
  await raw.locator('.toast.error').waitFor({ timeout: 60000 });
  await raw.locator('.toast-close').click();
  await input.setInputFiles('tests/sensor.dng');
  await raw.locator('.photo-stage>canvas').first().waitFor({ timeout: 60000 });
  assert.equal(await raw.locator('.file-dims').textContent(), '320 × 192');
  await raw.close();
  console.log('Page hide, session recovery, EXIF orientation and RAW worker restart passed');
}
try {
  for (const [name, engine] of [
    ['chrome', chromium],
    ['firefox', firefox],
    ['webkit', webkit],
  ]) {
    const browser = await engine.launch(
      engine === chromium
        ? { channel: process.env.CHROME_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader'] }
        : {},
    );
    try {
      for (const width of [1366, 375]) await journey(browser, name, width);
      if (engine === chromium) await recovery(browser);
    } finally {
      await browser.close();
    }
  }
} finally {
  server.httpServer.close();
}
