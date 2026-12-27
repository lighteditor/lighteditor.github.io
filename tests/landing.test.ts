// Shift-left checks for the landing page: no build and no browser, so they run on every commit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const read = (path: string) => readFileSync(path, 'utf8');
const html = read('landing/index.html');
const css = read('landing/site.css');
const origin = 'https://lighteditor.github.io';

const text = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
type Node = {
  '@type': string;
  url: string;
  name: string;
  alternateName: string;
  dateModified: string;
  offers: { price: string };
  aggregateRating?: unknown;
  review?: unknown;
  mainEntity: { name: string; acceptedAnswer: { text: string } }[];
};
type Manifest = {
  start_url: string;
  short_name: string;
  categories: string[];
  icons: { src: string; sizes: string }[];
  screenshots: { src: string }[];
};
const meta = (key: string) =>
  html.match(new RegExp(`<meta\\s+(?:name|property)="${key}"\\s+content="([^"]*)"`))?.[1] ?? '';
const graph = () =>
  JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])[
    '@graph'
  ] as Node[];
const node = (type: string) => graph().find((n) => n['@type'] === type)!;

test('document basics for search', () => {
  assert.match(html, /<html lang="en"/);
  const title = text(html.match(/<title>([\s\S]*?)<\/title>/)![1]);
  assert.ok(title.length >= 30 && title.length <= 65, 'title length ' + title.length);
  const description = meta('description');
  assert.ok(description.length >= 110 && description.length <= 160, 'description length');
  assert.ok(html.includes(`<link rel="canonical" href="${origin}/"`));
  assert.match(meta('robots'), /max-image-preview:large/);
  for (const key of ['og:title', 'og:description', 'og:image', 'og:image:alt', 'og:site_name'])
    assert.ok(meta(key), key);
  assert.equal(meta('twitter:card'), 'summary_large_image');
});

test('one h1 and no skipped heading levels', () => {
  const levels = Array.from(html.matchAll(/<h([1-6])[\s>]/g), (m) => Number(m[1]));
  assert.equal(levels.filter((l) => l === 1).length, 1);
  assert.equal(levels[0], 1);
  levels.reduce((previous, level) => {
    assert.ok(level <= previous + 1, `h${previous} followed by h${level}`);
    return level;
  });
});

test('answer engines: a plain definition and FAQ markup that matches the page', () => {
  assert.match(text(html), /Simple Photo Editor is a free photo editor that runs in your browser/);
  const visible = Array.from(
    html.matchAll(/<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>/g),
    (m) => [text(m[1]), text(m[2])],
  );
  const marked = node('FAQPage').mainEntity.map((q) => [q.name, q.acceptedAnswer.text]);
  assert.ok(marked.length >= 8);
  for (const pair of marked)
    assert.deepEqual(
      visible.find((v) => v[0] === pair[0]),
      pair,
    );
});

test('structured data describes the free web app truthfully', () => {
  const app = node('WebApplication');
  assert.equal(app.url, origin + '/editor/');
  assert.equal(app.offers.price, '0');
  assert.ok(!app.aggregateRating && !app.review, 'no invented ratings');
  assert.equal(new Set([app.name, ...[app.alternateName].flat()]).size, 2);
  assert.ok(read('landing/sitemap.xml').includes(`<lastmod>${app.dateModified}</lastmod>`));
  assert.ok(read('landing/llms.txt').includes('Updated: ' + app.dateModified));
});

test('claims match the product and nothing is made up', () => {
  const count = JSON.parse(read('src/data/presets.json')).tier1.length;
  const claims = Array.from(text(html).matchAll(/(\d+)\s+(?:filters|looks)/g));
  assert.ok(claims.length);
  for (const [, n] of claims) assert.equal(Number(n), count);
  assert.match(html, /8-bit render/);
  assert.match(html, /Rachel Michetti/);
  assert.doesNotMatch(text(html), /trusted by|\$\s?[1-9]|testimonial|lorem ipsum|Pallet Ross/i);
});

test('images are described, sized and deferred', () => {
  const images = Array.from(html.matchAll(/<img\b[^>]*>/g), (m) => m[0]);
  assert.ok(images.length >= 6);
  for (const img of images) {
    assert.match(img, /\salt="/, img);
    assert.match(img, /\swidth="\d+"/, img);
    assert.match(img, /\sheight="\d+"/, img);
  }
});

test('strict CSP still holds: nothing inline, nothing third party', () => {
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /\sstyle="|\son[a-z]+="|<style[\s>]/);
  for (const [tag] of html.matchAll(/<script\b[^>]*>/g))
    assert.match(tag, /\ssrc="\/|type="application\/ld\+json"/);
  assert.doesNotMatch(html, /(?:src)="https?:/);
  assert.doesNotMatch(css, /url\(\s*['"]?https?:/);
});

test('every local reference resolves', () => {
  const refs = [
    ...Array.from(html.matchAll(/(?:src|href)="(\/[^"#?]*)/g), (m) => m[1]),
    ...Array.from(css.matchAll(/url\(['"]?(\/[^)'"]+)/g), (m) => m[1]),
  ];
  for (const ref of refs) {
    if (ref === '/' || ref.startsWith('/editor/')) continue;
    assert.ok(existsSync('landing' + ref), ref);
  }
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g))
    assert.ok(html.includes(`id="${id}"`), '#' + id);
});

test('weight budgets', () => {
  assert.ok(Buffer.byteLength(html) <= 48 * 1024, 'HTML ' + Buffer.byteLength(html));
  assert.ok(statSync('landing/site.css').size <= 32 * 1024, 'CSS');
  assert.ok(statSync('landing/site.js').size <= 12 * 1024, 'JS');
  const media = new Set(
    Array.from((html + css).matchAll(/\/media\/[\w-]+\.\w+/g), (m) => 'landing' + m[0]),
  );
  let total = 0;
  for (const file of media) {
    assert.ok(statSync(file).size < 128 * 1024, file);
    total += statSync(file).size;
  }
  assert.ok(total < 900 * 1024, 'media total ' + total);
});

test('install surface (ASO): manifest with icons and screenshots', () => {
  assert.match(html, /rel="manifest" href="\/manifest.webmanifest"/);
  assert.match(html, /manifest-src 'self'/);
  const manifest = JSON.parse(read('landing/manifest.webmanifest')) as Manifest;
  assert.equal(manifest.start_url, '/editor/');
  assert.ok(manifest.short_name.length <= 12);
  assert.ok(manifest.categories.includes('photo'));
  for (const size of ['192x192', '512x512'])
    assert.ok(
      manifest.icons.some((i) => i.sizes === size),
      size,
    );
  assert.ok(manifest.screenshots.length >= 3);
  for (const file of [...manifest.icons, ...manifest.screenshots])
    assert.ok(existsSync('landing' + file.src), file.src);
});

// Apple Human Interface Guidelines: Typography, Motion, Accessibility.
test('HIG: system font, legible sizes and weights, user preferences', () => {
  assert.match(css, /-apple-system/);
  for (const [, px] of css.matchAll(/font(?:-size)?:[^;]*?\b(\d+(?:\.\d+)?)px/g))
    assert.ok(Number(px) >= 11, px + 'px is below the 11pt minimum');
  assert.doesNotMatch(css, /font-weight:\s*[123]00/);
  for (const query of [
    'prefers-reduced-motion',
    'prefers-color-scheme: dark',
    'prefers-contrast: more',
    'prefers-reduced-transparency',
  ])
    assert.ok(css.includes(query), query);
});

test('HIG: text tokens keep 4.5:1 contrast in light and dark', () => {
  const tokens = (block: string) =>
    Object.fromEntries(
      Array.from(block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\b/gi), (m) => [m[1], m[2]]),
    );
  const light = tokens(css.match(/:root\s*{([^}]*)}/)![1]);
  const dark = { ...light, ...tokens(css.match(/:root\[data-theme='dark'\]\s*{([^}]*)}/)![1]) };
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (const theme of [light, dark])
    for (const [fg, bg] of [
      ['label', 'bg'],
      ['label', 'card'],
      ['label-2', 'bg'],
      ['label-2', 'card'],
      ['accent-text', 'bg'],
      ['red-text', 'bg'],
      ['on-accent', 'accent'],
      ['on-label', 'label'],
    ]) {
      const [a, b] = [lum(theme[fg]), lum(theme[bg])].sort((x, y) => y - x);
      assert.ok((a + 0.05) / (b + 0.05) >= 4.5, `${fg} on ${bg}: ${theme[fg]} / ${theme[bg]}`);
    }
});
