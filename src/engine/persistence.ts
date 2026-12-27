import type { EditState, PhotoMeta } from '../types/editor';
import { createLogger } from './logger';

const log = createLogger('persistence');

const DB_NAME = 'simple-photo-editor-v1';
const STORE_NAME = 'session';
const SESSION_KEY = 'current';

type SavedSession = {
  blob: Blob;
  meta: PhotoMeta;
  editState: EditState;
  savedAt: number;
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function writeSession(payload: SavedSession | null) {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      const store = tx.objectStore(STORE_NAME);
      if (payload) store.put(payload, SESSION_KEY);
      else store.delete(SESSION_KEY);
    });
  } finally {
    db.close();
  }
}

// Never let an older save finish after a later save or an explicit deletion.
let pending = Promise.resolve(true);
function enqueue(payload: SavedSession | null) {
  pending = pending.then(async () => {
    try {
      await writeSession(payload);
      return true;
    } catch (err) {
      log.warn(
        payload ? 'Failed to save session to IndexedDB' : 'Failed to clear session from IndexedDB',
        { err },
      );
      return false;
    }
  });
  return pending;
}

export function saveSession(blob: Blob, meta: PhotoMeta, editState: EditState) {
  return enqueue({ blob, meta, editState, savedAt: Date.now() });
}
export function clearSession() {
  return enqueue(null);
}

export async function loadSession(onError?: () => void): Promise<SavedSession | null> {
  try {
    const db = await openDb();
    try {
      return await new Promise<SavedSession | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(SESSION_KEY);
        tx.oncomplete = () => resolve((req.result as SavedSession | undefined) ?? null);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch (err) {
    log.warn('Failed to load session from IndexedDB', { err });
    onError?.();
    return null;
  }
}
