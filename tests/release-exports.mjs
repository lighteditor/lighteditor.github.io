import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

export async function fixture(page) {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgb(80,40,20)';
    ctx.fillRect(0, 0, 48, 64);
    ctx.fillStyle = 'rgb(20,50,100)';
    ctx.fillRect(48, 0, 48, 32);
    return canvas.toDataURL().split(',')[1];
  });
  return { name: 'private-fixture.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}

function checkTiff(bytes, format) {
  assert.equal(bytes.readUInt32LE(0), 0x002a4949);
  const offset = bytes.readUInt32LE(4);
  const tags = new Map();
  for (let i = 0; i < bytes.readUInt16LE(offset); i++) {
    const start = offset + 2 + i * 12;
    tags.set(bytes.readUInt16LE(start), bytes.readUInt32LE(start + 8));
  }
  assert.equal(tags.get(256), 96);
  assert.equal(tags.get(257), 64);
  assert.equal(tags.get(273) + tags.get(279), bytes.length);
  assert.equal(
    bytes.readUInt16LE(tags.get(258)),
    format === 'TIFF' ? 8 : format === 'Float TIFF' ? 32 : 16,
  );
  if (format === 'Float TIFF') assert.equal(bytes.readUInt16LE(tags.get(339)), 3);
  if (format === 'DNG') {
    assert.equal(tags.get(50706), 0x401);
    assert.equal(tags.get(262), 34892);
  }
}

const extensions = {
  PNG: 'png',
  JPEG: 'jpg',
  'HDR JPEG': 'jpg',
  WebP: 'webp',
  AVIF: 'avif',
  JXL: 'jxl',
  TIFF: 'tif',
  'TIFF 16': 'tif',
  'Float TIFF': 'tif',
  DNG: 'dng',
  HDR: 'hdr',
  'Flat PSD': 'psd',
};
export async function checkExports(page) {
  const canvas = page.locator('.photo-stage>canvas').first();
  const preview = await canvas.evaluate((c) =>
    Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data),
  );
  assert.equal(preview.length, 96 * 64 * 4);
  // Fixed reference for the two painted regions at +10 exposure, including transparent pixels.
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 96; x++) {
      const expected = x < 48 ? [85, 42, 21, 255] : y < 32 ? [21, 53, 106, 255] : [0, 0, 0, 0];
      const i = (y * 96 + x) * 4;
      assert.ok(
        expected.every((value, c) => Math.abs(preview[i + c] - value) <= 1),
        'Pixel regression at ' + x + ',' + y,
      );
    }
  for (const [format, ext] of Object.entries(extensions)) {
    await page.locator('.toolbar .btn-primary').click();
    const buttons = page.locator('.export-format-grid button');
    await buttons.first().waitFor();
    assert.equal(
      await buttons.count(),
      Object.keys(extensions).length,
      'Update the export verification matrix',
    );
    const button = buttons.filter({
      hasText: new RegExp('^' + format + '( unavailable in this browser)?$'),
    });
    if (['WebP', 'AVIF', 'JXL'].includes(format)) {
      const supported = await page.evaluate((ext) => {
        const c = document.createElement('canvas');
        return c.toDataURL('image/' + ext).startsWith('data:image/' + ext + ';');
      }, ext);
      assert.equal(await button.isEnabled(), supported, format);
      if (!supported) {
        await page.getByRole('button', { name: 'Cancel', exact: true }).click();
        console.log(format, 'unavailable as expected');
        continue;
      }
    }
    await button.click();
    const pending = page.waitForEvent('download');
    await page.locator('.modal-footer .btn-primary').click();
    const download = await pending;
    assert.ok(download.suggestedFilename().endsWith('.' + ext), format);
    const bytes = await readFile(await download.path());
    if (ext === 'tif' || ext === 'dng') checkTiff(bytes, format);
    if (ext === 'psd') {
      assert.equal(bytes.toString('ascii', 0, 4), '8BPS');
      assert.equal(bytes.readUInt32BE(14), 64);
      assert.equal(bytes.readUInt32BE(18), 96);
      assert.equal(bytes.length, 40 + 96 * 64 * 4);
    }
    if (ext === 'hdr')
      assert.match(bytes.toString('ascii', 0, 55), /^#\?RADIANCE[\s\S]*-Y 64 \+X 96/);
    if (ext === 'jpg') {
      assert.equal(bytes.readUInt16BE(0), 0xffd8);
      assert.equal(bytes.includes('MPF\0'), format === 'HDR JPEG');
      if (format === 'HDR JPEG') assert.ok(bytes.includes('hdrgm:GainMapMax'));
    }
    if (ext === 'webp') assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    if (ext === 'avif') assert.ok(bytes.subarray(0, 32).includes('avif'));
    if (ext === 'jxl')
      assert.ok(bytes.readUInt16BE(0) === 0xff0a || bytes.toString('ascii', 4, 8) === 'JXL ');
    if (ext === 'png') {
      assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      const pixels = await page.evaluate(async (encoded) => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + encoded;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return Array.from(ctx.getImageData(0, 0, img.width, img.height).data);
      }, bytes.toString('base64'));
      assert.equal(pixels.length, preview.length);
      const maxError = pixels.reduce((peak, v, i) => Math.max(peak, Math.abs(v - preview[i])), 0);
      assert.ok(maxError <= 1, 'PNG preview/export difference ' + maxError);
    }
    console.log(format, 'verified', bytes.length, 'bytes');
  }
}
