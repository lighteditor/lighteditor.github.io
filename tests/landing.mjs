// Behaviour of the built landing page in a real browser. Run after `npm run build:pages`.
import { chromium } from 'playwright';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const server = await preview({
  configFile: false,
  appType: 'mpa',
  build: { outDir: 'dist/pages' },
  preview: { port: 0, host: '127.0.0.1' },
});
const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
const axe = await readFile('node_modules/axe-core/axe.min.js', 'utf8');

async function open(options = {}, path = '/') {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 860 },
    ...options,
  });
  const page = await context.newPage();
  const issues = [];
  page.on('pageerror', (e) => issues.push(e.message));
  page.on('console', (m) => m.type() === 'error' && issues.push(m.text()));
  page.on('request', (r) => {
    if (r.url().startsWith('http') && new URL(r.url()).origin !== origin) issues.push(r.url());
  });
  page.on('response', (r) => r.status() >= 400 && issues.push(r.status() + ' ' + r.url()));
  await page.goto(origin + path);
  return { context, page, issues };
}
// Visit every section so reveal-on-scroll content reaches its final state.
async function scrollThrough(page) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= height; y += 400) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(2000);
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

async function check(name, run) {
  try {
    await run();
    console.log('pass', name);
  } catch (error) {
    process.exitCode = 1;
    console.log('FAIL', name, '\n  ', String(error.message).slice(0, 700));
  }
}

await check('no overflow, errors or third-party requests from 320 to 1600px', async () => {
  for (const width of [320, 375, 768, 1024, 1366, 1600]) {
    const { context, page, issues } = await open({ viewport: { width, height: 820 } });
    await scrollThrough(page);
    assert.equal(await overflow(page), 0, 'overflow at ' + width);
    assert.deepEqual(issues, [], 'at ' + width);
    await context.close();
  }
});

await check('controls are at least 44 by 44 (HIG)', async () => {
  for (const width of [375, 1366]) {
    const { context, page } = await open({ viewport: { width, height: 820 } });
    await scrollThrough(page);
    const small = await page.evaluate(() =>
      Array.from(document.querySelectorAll('a[href], button, summary, input'))
        .filter((el) => el.checkVisibility() && !el.classList.contains('skip'))
        .map((el) => {
          const box = (el.closest('label') ?? el).getBoundingClientRect();
          return [el.outerHTML.slice(0, 80), Math.round(box.width), Math.round(box.height)];
        })
        .filter(([, w, h]) => w < 44 || h < 44),
    );
    assert.deepEqual(small, [], 'at ' + width);
    await context.close();
  }
});

await check('axe finds nothing in light or dark, at desktop and phone width', async () => {
  for (const colorScheme of ['light', 'dark'])
    for (const width of [375, 1366]) {
      const { context, page } = await open({
        colorScheme,
        viewport: { width, height: 820 },
        reducedMotion: 'reduce',
        bypassCSP: true,
      });
      await page.addScriptTag({ content: axe });
      const found = await page.evaluate(async () =>
        (await window.axe.run()).violations.map((v) => [v.id, v.nodes[0].target.join(' ')]),
      );
      assert.deepEqual(found, [], colorScheme + ' ' + width);
      await context.close();
    }
});

await check('reduced motion shows everything at once and runs no animation', async () => {
  const { context, page } = await open({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  const state = await page.evaluate(() => ({
    running: document.getAnimations().filter((a) => a.playState === 'running').length,
    hidden: Array.from(document.querySelectorAll('h1, h2, h3, main p')).filter(
      (el) => el.checkVisibility() && !el.checkVisibility({ opacityProperty: true }),
    ).length,
  }));
  assert.deepEqual(state, { running: 0, hidden: 0 });
  await context.close();
});

await check('readable and navigable without JavaScript', async () => {
  const { context, page } = await open({ javaScriptEnabled: false });
  for (const heading of await page.locator('h1, h2').all())
    assert.ok(await heading.isVisible(), await heading.textContent());
  await page.locator('#faq summary').first().click();
  assert.ok(await page.locator('#faq details p').first().isVisible());
  assert.ok((await page.getByRole('link', { name: 'Open editor' }).count()) >= 2);
  assert.equal(await page.locator('button:visible').count(), 0, 'dead buttons');
  await context.close();
});

await check('200% text size does not overflow', async () => {
  for (const width of [375, 1366]) {
    const { context, page } = await open({
      viewport: { width, height: 820 },
      reducedMotion: 'reduce',
      bypassCSP: true,
    });
    await page.addStyleTag({ content: 'html{font-size:200%!important}' });
    assert.equal(await overflow(page), 0, 'at ' + width);
    await context.close();
  }
});

await check('keyboard, theme, pause, carousel, tabs and compare work', async () => {
  const { context, page, issues } = await open();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.className), 'skip');
  await page.locator('.tt').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');

  const pause = page.getByRole('button', { name: 'Pause motion' });
  await pause.click();
  await page.waitForTimeout(100);
  const moving = () =>
    page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity)
          .length,
    );
  assert.equal(await moving(), 0);
  await page.getByRole('button', { name: 'Play motion' }).click();
  await page.waitForTimeout(100);
  assert.ok((await moving()) > 0);

  const track = page.locator('#tools .track');
  await track.scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Next tool' }).click();
  await page.waitForTimeout(900);
  assert.ok((await track.evaluate((el) => el.scrollLeft)) > 0);

  const tab = page.getByRole('tab', { name: 'Library' });
  await tab.click();
  assert.equal(await tab.getAttribute('aria-selected'), 'true');
  await tab.press('ArrowRight');
  assert.equal(
    await page.getByRole('tab', { name: 'Export' }).getAttribute('aria-selected'),
    'true',
  );

  await page.locator('.ba input').press('ArrowRight');
  assert.equal(await page.locator('.ba').evaluate((el) => el.style.getPropertyValue('--p')), '51%');
  assert.deepEqual(issues, []);
  await context.close();
});

await check('layout stays stable (CLS below 0.1)', async () => {
  const { context, page } = await open();
  await page.evaluate(() => {
    window.cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) window.cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await scrollThrough(page);
  const cls = await page.evaluate(() => window.cls);
  assert.ok(cls < 0.1, 'CLS ' + cls);
  await context.close();
});

await browser.close();
server.httpServer.close();
