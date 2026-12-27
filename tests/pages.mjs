import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// Use the same paths as production, with no Vite middleware supplying security headers.
const server = process.env.PAGES_URL
  ? null
  : await preview({
      configFile: false,
      appType: 'mpa',
      build: { outDir: 'dist/pages' },
      preview: { port: 0, host: '127.0.0.1' },
    });
const url = process.env.PAGES_URL || 'http://127.0.0.1:' + server.httpServer.address().port;
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
try {
  for (const width of [375, 1366]) {
    const page = await browser.newPage({ viewport: { width, height: 820 }, hasTouch: width < 500 });
    page.setDefaultTimeout(15000);
    const failures = [];
    page.on('pageerror', (e) => failures.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') failures.push(m.text().slice(0, 150));
    });
    page.on('response', (r) => {
      if (r.status() >= 400) failures.push(r.url());
    });
    page.on('request', (r) => {
      if (r.url().startsWith('http') && (r.method() !== 'GET' || new URL(r.url()).origin !== url))
        failures.push(r.method() + ' ' + r.url());
    });
    const button = (name) => page.getByRole('button', { name, exact: true });
    const locator = (s) => page.locator(s);
    await page.goto(url + '/');
    const structured = JSON.parse(
      await locator('script[type="application/ld+json"]').textContent(),
    );
    assert.ok(structured['@graph'].some((item) => item['@type'] === 'WebApplication'));
    for (const href of await locator('a[href^="#"]').evaluateAll((links) =>
      links.map((l) => l.hash),
    )) {
      assert.equal(await locator(href).count(), 1);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await locator('.tt').click();
    assert.equal(await locator('html').getAttribute('data-theme'), 'dark');
    await page.getByRole('tab', { name: 'Library' }).click();
    assert.ok(await locator('#p-lib').isVisible());
    await locator('.ba input').press('ArrowRight');
    assert.equal(await locator('.ba').evaluate((el) => el.style.getPropertyValue('--p')), '51%');
    await page.getByRole('link', { name: 'Try a sample photo' }).click();
    await locator('.photo-stage > canvas').first().waitFor();
    assert.equal(await locator('html').getAttribute('data-theme'), 'dark');
    assert.match(
      await locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content'),
      /connect-src 'self'/,
    );
    const slider = page.getByRole('slider', { name: 'Exposure', exact: true });
    await slider.press('ArrowRight');
    assert.equal(await slider.inputValue(), '1');
    await button('Export').click();
    await button('DNG').click();
    await page.getByText(/uses an 8-bit render/).waitFor();
    await button('PNG').click();
    const download = page.waitForEvent('download');
    await locator('.modal-footer .btn-primary').click();
    const file = await download;
    assert.match(file.suggestedFilename(), /\.png$/);
    const data = await readFile(await file.path());
    assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(data.readUInt32BE(16), 820);
    await page.waitForTimeout(650);
    await page.goto(url + '/editor/?demo=coffee');
    await page.getByText(/Kept your current photo/).waitFor();
    await button('Adjust').click();
    await slider.waitFor();
    assert.equal(await slider.inputValue(), '1');
    page.once('dialog', (d) => d.accept());
    await button('Close photo').click();
    await locator('.empty-state').waitFor();
    await page.reload();
    await locator('.empty-state').waitFor();
    assert.equal(
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            const req = indexedDB.open('simple-photo-editor-v1');
            req.onsuccess = () => {
              const db = req.result;
              const read = db.transaction('session').objectStore('session').count();
              read.onsuccess = () => {
                resolve(read.result);
                db.close();
              };
            };
          }),
      ),
      0,
    );
    assert.deepEqual(failures, []);
    if (width === 1366) {
      // A denied write must be visible. A failed deletion must keep the photo open.
      await page.evaluate(() => {
        const original = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function (store, mode, ...args) {
          if (store === 'session' && mode === 'readwrite')
            throw new DOMException('Storage full', 'QuotaExceededError');
          return original.call(this, store, mode, ...args);
        };
      });
      await button('Try a sample photo').click();
      await page.getByText(/Autosave failed/).waitFor();
      page.once('dialog', (d) => d.accept());
      await button('Close photo').click();
      await page.getByText(/Could not clear the saved session/).waitFor();
      assert.ok(await locator('.photo-stage > canvas').first().isVisible());
    }
    console.log(
      width,
      'px: previews, theme, sample, edit, PNG bytes, restored work and deletion passed',
    );
    await page.close();
  }
} finally {
  await browser.close();
  server?.httpServer.close();
}
