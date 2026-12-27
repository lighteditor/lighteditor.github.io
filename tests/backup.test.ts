import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSafeBackupPath, isQuotaError, validateBackupManifest } from '../src/engine/backup.ts';
import { createDefaultEditState } from '../src/types/editor.ts';

test('isQuotaError detects browser quota errors and ignores unrelated errors', () => {
  const domErr = new Error('Storage limit exceeded');
  domErr.name = 'QuotaExceededError';
  assert.equal(isQuotaError(domErr), true);

  const geckoErr = { name: 'NS_ERROR_DOM_QUOTA_REACHED' };
  assert.equal(isQuotaError(geckoErr), true);

  assert.equal(isQuotaError(new Error('disk quota reached')), true);
  assert.equal(isQuotaError(new Error('network failure')), false);
  assert.equal(isQuotaError(null), false);
  assert.equal(isQuotaError('quota'), false);
});

test('buildSafeBackupPath sanitizes IDs and filenames against path traversal', () => {
  const p = buildSafeBackupPath('../evil/id:1', '../../secret photo?.jpg');
  assert.equal(p, 'files/evilid1-____secret_photo_.jpg');
  assert.equal(p.includes('..'), false);
  assert.equal(buildSafeBackupPath('***', '***'), 'files/item-___');
});

test('validateBackupManifest accepts valid manifests and filters unsafe or malformed entries', () => {
  const validEdits = createDefaultEditState();
  const manifest = validateBackupManifest({
    format: 'simple-photo-editor.library',
    version: 1,
    createdAt: 1234,
    entries: [
      {
        id: 'photo-1',
        fileName: 'sunset.jpg',
        mimeType: 'image/jpeg',
        lastModified: 1000,
        filePath: 'files/photo-1-sunset.jpg',
        thumb: 'data:image/jpeg;base64,AA==',
        edits: validEdits,
        point: { lat: 37.77, lon: -122.42 },
        rating: 9,
        album: 'Travel',
        tags: 'sunset coast',
        flag: 'Pick',
        versions: [
          { name: 'v1', state: validEdits },
          { name: 'bad', state: { version: 'wrong' } },
        ],
      },
      // Duplicate ID must be dropped
      {
        id: 'photo-1',
        fileName: 'dup.jpg',
        filePath: 'files/photo-1-dup.jpg',
      },
      // Path traversal must be dropped
      {
        id: 'photo-evil',
        fileName: 'evil.jpg',
        filePath: 'files/../etc/passwd',
      },
      // Non-files prefix must be dropped
      {
        id: 'photo-prefix',
        fileName: 'other.jpg',
        filePath: 'other/photo.jpg',
      },
      // Out-of-range GPS should be dropped while entry is kept
      {
        id: 'photo-2',
        fileName: 'bad-gps.jpg',
        filePath: 'files/photo-2-bad-gps.jpg',
        point: { lat: 999, lon: 10 },
        rating: -3,
        edits: 'invalid',
      },
    ],
  });

  assert.equal(manifest.format, 'simple-photo-editor.library');
  assert.equal(manifest.version, 1);
  assert.equal(manifest.createdAt, 1234);
  assert.equal(manifest.entries.length, 2);

  assert.equal(manifest.entries[0].id, 'photo-1');
  assert.equal(manifest.entries[0].rating, 5);
  assert.deepEqual(manifest.entries[0].point, { lat: 37.77, lon: -122.42 });
  assert.equal(manifest.entries[0].versions.length, 1);

  assert.equal(manifest.entries[1].id, 'photo-2');
  assert.equal(manifest.entries[1].point, undefined);
  assert.equal(manifest.entries[1].rating, 0);
  assert.equal(manifest.entries[1].mimeType, 'application/octet-stream');
});

test('validateBackupManifest rejects wrong shape or unrecognized format', () => {
  assert.throws(() => validateBackupManifest(null), /Invalid backup manifest/);
  assert.throws(() => validateBackupManifest([]), /Invalid backup manifest/);
  assert.throws(
    () => validateBackupManifest({ format: 'other', version: 1, entries: [] }),
    /Unrecognized library backup format/,
  );
  assert.throws(
    () =>
      validateBackupManifest({
        format: 'simple-photo-editor.library',
        version: 2,
        entries: [],
      }),
    /Unrecognized library backup format/,
  );
});

import {
  createLibraryBackup,
  readLibraryBackup,
  type BackupEntryInput,
} from '../src/engine/backup.ts';
test('selection backup restores filtered edits, versions and face labels on a blank device', async () => {
  const edits = createDefaultEditState();
  edits.filter = { id: 'dune', intensity: 0 };
  const faceTags = [{ name: 'Person', box: { x: 0.1, y: 0.2, width: 0.2, height: 0.1 } }];
  const item: BackupEntryInput = {
    id: 'a/b',
    file: new File(['first'], 'file.jpg', { type: 'image/jpeg' }),
    thumb: '',
    edits,
    faceTags,
    tags: 'test',
    album: 'A',
    flag: 'Pick',
    rating: 4,
    versions: [{ name: 'original', state: edits }],
  };
  const other = { ...item, id: 'ab', file: new File(['second'], 'file.jpg') };
  const zip = await createLibraryBackup([item, other], () => {});
  const file = new File([zip], 'test.zip');
  const { imported } = await readLibraryBackup(file, new Set());
  assert.equal(imported.length, 2);
  assert.deepEqual(imported[0].edits, edits);
  assert.deepEqual(imported[0].versions, item.versions);
  assert.deepEqual(imported[0].faceTags, faceTags);
  assert.equal(await imported[0].file.text(), 'first');
  assert.equal(await imported[1].file.text(), 'second');
  assert.equal((await readLibraryBackup(file, new Set([item.id]))).skipped, 1);
});
test('reject backups exceeding restore limits before reading originals', async () => {
  const large = { id: '1', file: { name: 'a.jpg', size: 512 * 1024 * 1024 } } as BackupEntryInput;
  await assert.rejects(
    createLibraryBackup([large], () => {}),
    /512 MB/,
  );
  await assert.rejects(
    createLibraryBackup(Array(5000).fill(large), () => {}),
    /4,999/,
  );
});
