import { loadCatalogue } from '../data/presets';
import type { FaceTag } from './people';
import type { Info } from './catalog';
import type { Position } from './location';
import type { EditState } from '../types/editor';
import { createDefaultEditState } from '../types/editor';
import { validatePreset, saveFile } from './presetFiles';

export type BackupEntryRecord = Info & {
  id: string;
  fileName: string;
  mimeType: string;
  lastModified: number;
  filePath: string;
  thumb: string;
  edits: EditState;
  point?: Position;
  people?: string;
  faceTags?: FaceTag[];
  title?: string;
  caption?: string;
  copyright?: string;
  stackId?: string;
  deleted?: boolean;
  album: string;
  rating: number;
  flag: string;
  tags: string;
  versions: { name: string; state: EditState }[];
};

export type LibraryBackupManifest = {
  format: 'simple-photo-editor.library';
  version: 1;
  createdAt: number;
  entries: BackupEntryRecord[];
};

export type BackupEntryInput = Info & {
  id: string;
  file: File;
  thumb: string;
  edits: EditState;
  point?: Position;
  people?: string;
  faceTags?: FaceTag[];
  title?: string;
  caption?: string;
  copyright?: string;
  stackId?: string;
  deleted?: boolean;
  album: string;
  rating: number;
  flag: string;
  tags: string;
  versions: { name: string; state: EditState }[];
};

export function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const name = (err as { name?: string }).name ?? '';
  const msg = String((err as { message?: string }).message ?? '').toLowerCase();
  return (
    name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || msg.includes('quota')
  );
}

export function buildSafeBackupPath(id: string, name: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'item';
  const safeName =
    name
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .replace(/\.{2,}/g, '_')
      .slice(0, 96) || 'photo';
  return `files/${safeId}-${safeName}`;
}

function readFaceTags(value: unknown): FaceTag[] | undefined {
  if (!Array.isArray(value)) return;
  return value.flatMap((tag) => {
    if (typeof tag?.name !== 'string' || !tag.box) return [];
    const { x, y, width, height } = tag.box;
    if (
      ![x, y, width, height].every((v) => Number.isFinite(v) && v >= 0 && v <= 1) ||
      !width ||
      !height
    )
      return [];
    return [{ name: tag.name, box: { x, y, width, height } }];
  });
}
function readEditState(value: unknown): EditState {
  const s = value as EditState;
  validatePreset({ version: 1, ...s });
  if (
    ![0, 90, 180, 270].includes(s.rotation) ||
    !Number.isFinite(s.straighten) ||
    Math.abs(s.straighten) > 45 ||
    typeof s.flip?.x !== 'boolean' ||
    typeof s.flip?.y !== 'boolean' ||
    !Array.isArray(s.texts) ||
    s.texts.some(
      (t) =>
        !t ||
        ![t.id, t.text, t.font, t.color, t.align].every((v) => typeof v === 'string') ||
        ![t.x, t.y, t.size, t.opacity].every(Number.isFinite),
    )
  )
    throw Error('Invalid edit state');
  if (s.crop !== null) {
    const { x, y, width, height } = s.crop;
    if (
      ![x, y, width, height].every(Number.isFinite) ||
      x < 0 ||
      y < 0 ||
      width <= 0 ||
      height <= 0 ||
      x + width > 1.00001 ||
      y + height > 1.00001
    )
      throw Error('Invalid crop');
  }
  return s;
}

export function validateBackupManifest(raw: unknown): LibraryBackupManifest {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw Error('Invalid backup manifest.');
  }
  const obj = raw as Record<string, unknown>;
  if (
    obj.format !== 'simple-photo-editor.library' ||
    obj.version !== 1 ||
    !Array.isArray(obj.entries)
  ) {
    throw Error('Unrecognized library backup format.');
  }
  const entries: BackupEntryRecord[] = [];
  const seenIds = new Set<string>();
  for (const item of obj.entries) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const e = item as Record<string, unknown>;
    if (
      typeof e.id !== 'string' ||
      !e.id.trim() ||
      typeof e.fileName !== 'string' ||
      typeof e.filePath !== 'string'
    ) {
      continue;
    }
    if (seenIds.has(e.id)) continue;
    if (!e.filePath.startsWith('files/') || e.filePath.includes('..')) continue;
    seenIds.add(e.id);
    let edits = createDefaultEditState();
    try {
      if (e.edits && typeof e.edits === 'object') {
        edits = readEditState(e.edits);
      }
    } catch {
      edits = createDefaultEditState();
    }
    const validVersions: { name: string; state: EditState }[] = [];
    if (Array.isArray(e.versions)) {
      for (const v of e.versions) {
        if (!v || typeof v !== 'object') continue;
        const vr = v as { name?: unknown; state?: unknown };
        if (typeof vr.name !== 'string' || !vr.state || typeof vr.state !== 'object') continue;
        try {
          validVersions.push({ name: vr.name, state: readEditState(vr.state) });
        } catch {
          // Skip invalid version snapshot rather than smuggling malformed EditState
        }
      }
    }
    const point =
      e.point &&
      typeof e.point === 'object' &&
      Number.isFinite((e.point as Position).lat) &&
      Number.isFinite((e.point as Position).lon) &&
      Math.abs((e.point as Position).lat) <= 90 &&
      Math.abs((e.point as Position).lon) <= 180
        ? { lat: Number((e.point as Position).lat), lon: Number((e.point as Position).lon) }
        : undefined;
    entries.push({
      id: e.id,
      fileName: e.fileName,
      mimeType:
        typeof e.mimeType === 'string' && e.mimeType ? e.mimeType : 'application/octet-stream',
      lastModified:
        typeof e.lastModified === 'number' && Number.isFinite(e.lastModified)
          ? e.lastModified
          : Date.now(),
      filePath: e.filePath,
      thumb: typeof e.thumb === 'string' ? e.thumb : '',
      edits,
      point,
      faceTags: readFaceTags(e.faceTags),
      people: typeof e.people === 'string' ? e.people : undefined,
      title: typeof e.title === 'string' ? e.title : undefined,
      caption: typeof e.caption === 'string' ? e.caption : undefined,
      copyright: typeof e.copyright === 'string' ? e.copyright : undefined,
      stackId: typeof e.stackId === 'string' ? e.stackId : undefined,
      deleted: Boolean(e.deleted),
      album: typeof e.album === 'string' ? e.album : '',
      rating: typeof e.rating === 'number' ? Math.max(0, Math.min(5, Math.round(e.rating))) : 0,
      flag: typeof e.flag === 'string' ? e.flag : 'None',
      tags: typeof e.tags === 'string' ? e.tags : '',
      label: typeof e.label === 'string' ? e.label : 'None',
      iso: typeof e.iso === 'number' && Number.isFinite(e.iso) ? e.iso : undefined,
      camera: typeof e.camera === 'string' ? e.camera : undefined,
      lens: typeof e.lens === 'string' ? e.lens : undefined,
      captured: typeof e.captured === 'string' ? e.captured : undefined,
      added: typeof e.added === 'number' && Number.isFinite(e.added) ? e.added : undefined,
      modified:
        typeof e.modified === 'number' && Number.isFinite(e.modified) ? e.modified : undefined,
      versions: validVersions,
    });
  }
  return {
    format: 'simple-photo-editor.library',
    version: 1,
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : Date.now(),
    entries,
  };
}

const MAX_BACKUP_ZIP_BYTES = 512 * 1024 * 1024;
const MAX_BACKUP_UNCOMPRESSED_BYTES = 512 * 1024 * 1024;
const MAX_BACKUP_ENTRIES = 5000;
export async function createLibraryBackup(
  entries: BackupEntryInput[],
  notify: (msg: string) => void,
) {
  if (entries.length + 1 > MAX_BACKUP_ENTRIES)
    throw Error('A backup can contain at most 4,999 photos.');
  const total = entries.reduce((sum, e) => sum + e.file.size, 0);
  const tooLarge = 'Backup exceeds the 512 MB restore limit. Back up a smaller selection.';
  if (total > MAX_BACKUP_UNCOMPRESSED_BYTES) throw Error(tooLarge);
  const { zipSync, strToU8 } = await import('fflate');
  const archive: Record<string, Uint8Array> = {};
  const records: BackupEntryRecord[] = [];
  const ids = new Set<string>();
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!e.id.trim() || ids.has(e.id))
      throw Error('A photo has a missing or duplicate library ID.');
    ids.add(e.id);
    notify(`Backing up ${i + 1} of ${entries.length}…`);
    if (!e.file.size) throw Error('Cannot back up an empty file: ' + e.file.name);
    const filePath = buildSafeBackupPath(i + '-' + e.id, e.file.name);
    records.push({
      id: e.id,
      fileName: e.file.name,
      mimeType: e.file.type || 'application/octet-stream',
      lastModified: e.file.lastModified || Date.now(),
      filePath,
      thumb: e.thumb,
      edits: e.edits,
      point: e.point,
      faceTags: readFaceTags(e.faceTags),
      people: e.people,
      title: e.title,
      caption: e.caption,
      copyright: e.copyright,
      stackId: e.stackId,
      deleted: e.deleted,
      album: e.album,
      rating: e.rating,
      flag: e.flag,
      tags: e.tags,
      label: e.label,
      iso: e.iso,
      camera: e.camera,
      lens: e.lens,
      captured: e.captured,
      added: e.added,
      modified: e.modified,
      versions: e.versions,
    });
  }
  const manifest: LibraryBackupManifest = {
    format: 'simple-photo-editor.library',
    version: 1,
    createdAt: Date.now(),
    entries: records,
  };
  archive['manifest.json'] = strToU8(JSON.stringify(manifest));
  // Stored ZIP entries have a 30-byte local header and a 46-byte central
  // directory entry, each with an ASCII path. Include the end record, too.
  const zipBytes =
    total +
    archive['manifest.json'].length +
    22 +
    ['manifest.json', ...records.map((r) => r.filePath)].reduce(
      (n, path) => n + 76 + 2 * path.length,
      0,
    );
  if (zipBytes > MAX_BACKUP_ZIP_BYTES) throw Error(tooLarge);
  for (const [i, record] of records.entries()) {
    archive[record.filePath] = new Uint8Array(await entries[i].file.arrayBuffer());
  }
  const zip = zipSync(archive, { level: 0 });
  if (zip.length > MAX_BACKUP_ZIP_BYTES) throw Error(tooLarge);
  return new Blob([new Uint8Array(zip)], { type: 'application/zip' });
}

export async function exportLibraryBackup(
  entries: BackupEntryInput[],
  notify: (msg: string) => void,
) {
  const zip = await createLibraryBackup(entries, notify);
  const dateStamp = new Date().toISOString().slice(0, 10);
  saveFile(zip, `photo-library-backup-${dateStamp}.zip`);
}

export async function readLibraryBackup(
  zipFile: File,
  existingIds: Set<string>,
): Promise<{ imported: BackupEntryInput[]; skipped: number; invalid: number }> {
  if (zipFile.size === 0 || zipFile.size > MAX_BACKUP_ZIP_BYTES) {
    throw Error('Backup ZIP is empty or exceeds the 512 MB safety limit.');
  }
  const { unzipSync, strFromU8 } = await import('fflate');
  const bytes = new Uint8Array(await zipFile.arrayBuffer());
  let totalUncompressed = 0;
  let entryCount = 0;
  const files = unzipSync(bytes, {
    filter(file) {
      entryCount++;
      if (entryCount > MAX_BACKUP_ENTRIES) {
        throw Error('Backup ZIP contains too many entries.');
      }
      if (
        file.name !== 'manifest.json' &&
        (!file.name.startsWith('files/') || file.name.includes('..'))
      ) {
        return false;
      }
      totalUncompressed += file.originalSize || 0;
      if (totalUncompressed > MAX_BACKUP_UNCOMPRESSED_BYTES) {
        throw Error('Backup ZIP uncompressed contents exceed the 512 MB safety limit.');
      }
      return true;
    },
  });
  const manifestBytes = files['manifest.json'];
  if (!manifestBytes) throw Error('Backup ZIP is missing manifest.json.');
  // Preset validation needs the catalogue even on a fresh, empty browser.
  await loadCatalogue();
  const raw = JSON.parse(strFromU8(manifestBytes));
  const manifest = validateBackupManifest(raw);
  const imported: BackupEntryInput[] = [];
  let skipped = 0;
  let invalid = raw.entries.length - manifest.entries.length;
  for (const rec of manifest.entries) {
    if (existingIds.has(rec.id)) {
      skipped++;
      continue;
    }
    const payload = files[rec.filePath];
    if (!payload || payload.byteLength === 0) {
      invalid++;
      continue;
    }
    const file = new File([new Uint8Array(payload)], rec.fileName, {
      type: rec.mimeType,
      lastModified: rec.lastModified,
    });
    imported.push({
      id: rec.id,
      file,
      thumb: rec.thumb,
      edits: rec.edits,
      point: rec.point,
      faceTags: rec.faceTags,
      people: rec.people,
      title: rec.title,
      caption: rec.caption,
      copyright: rec.copyright,
      stackId: rec.stackId,
      deleted: rec.deleted,
      album: rec.album,
      rating: rec.rating,
      flag: rec.flag,
      tags: rec.tags,
      label: rec.label,
      iso: rec.iso,
      camera: rec.camera,
      lens: rec.lens,
      captured: rec.captured,
      added: rec.added,
      modified: rec.modified,
      versions: rec.versions,
    });
  }
  return { imported, skipped, invalid };
}

/**
 * Non-destructively scans an earlier embedded `lightcraft` IndexedDB database for
 * stored image files under `files` (excluding transient `originals/editor-*` staged entries)
 * and returns File objects so they can be copied into the current library.
 */
export async function scanLegacyLightCraftFiles(): Promise<File[]> {
  if (typeof indexedDB === 'undefined') return [];
  if (typeof indexedDB.databases === 'function') {
    const dbs = await indexedDB.databases();
    if (!dbs.some((d) => d.name === 'lightcraft')) return [];
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = (files: File[]) => {
      if (!settled) {
        settled = true;
        resolve(files);
      }
    };
    const req = indexedDB.open('lightcraft');
    req.onerror = () => done([]);
    req.onsuccess = () => {
      const db = req.result;
      try {
        if (!db.objectStoreNames.contains('files')) {
          db.close();
          return done([]);
        }
        const tx = db.transaction('files', 'readonly');
        const store = tx.objectStore('files');
        const keysReq = store.getAllKeys();
        const valsReq = store.getAll();
        tx.oncomplete = () => {
          db.close();
          const out: File[] = [];
          const keys = keysReq.result ?? [];
          const vals = valsReq.result ?? [];
          for (let i = 0; i < keys.length; i++) {
            const key = String(keys[i]);
            if (key.startsWith('originals/editor-')) continue;
            const raw = vals[i];
            if (!(raw instanceof Uint8Array) && !(raw instanceof ArrayBuffer)) continue;
            const name = key.split('/').pop() || `lightcraft-${i + 1}.jpg`;
            if (!/\.(jpe?g|png|webp|tiff?|dng|cr2|cr3|arw|nef|raf|orf|rw2|pef|srw)$/i.test(name)) {
              continue;
            }
            const mime = /\.png$/i.test(name)
              ? 'image/png'
              : /\.webp$/i.test(name)
                ? 'image/webp'
                : 'image/jpeg';
            const buf = raw instanceof Uint8Array ? new Uint8Array(raw) : new Uint8Array(raw);
            if (buf.byteLength > 0) out.push(new File([buf], name, { type: mime }));
          }
          done(out);
        };
        tx.onerror = () => {
          db.close();
          done([]);
        };
      } catch {
        db.close();
        done([]);
      }
    };
  });
}
