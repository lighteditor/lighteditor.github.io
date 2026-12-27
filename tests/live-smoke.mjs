import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';

const origin = 'https://lighteditor.github.io';
const home = await readFile('landing/index.html', 'utf8');
async function get(path) {
  const url = new URL(path, origin);
  assert.equal(url.origin, origin);
  url.searchParams.set('check', process.env.GITHUB_SHA ?? 'smoke');
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200, url.pathname);
  return response;
}

for (let attempt = 1; ; attempt++) {
  try {
    if (process.env.GITHUB_SHA) {
      const revision = await (await get('/revision.txt')).text();
      assert.equal(revision.trim(), process.env.GITHUB_SHA, 'Wrong deployed revision');
    }
    assert.equal(
      (await (await get('/')).text()).trim() === home.trim(),
      true,
      'Landing page is stale',
    );
    const html = await (await get('/editor/')).text();
    const entry = html.match(/src="(\/editor\/assets\/index-[\w-]+\.js)"/)?.[1];
    assert.ok(entry, 'Missing editor bundle');
    assert.match((await get(entry)).headers.get('content-type') ?? '', /javascript/);
    assert.match(
      (await get('/editor/sample.webp')).headers.get('content-type') ?? '',
      /image\/webp/,
    );
    console.log('Live landing page, editor, JS and sample are available.');
    break;
  } catch (error) {
    if (attempt >= 6) throw error;
    console.warn(error.message);
    await wait(10000);
  }
}
