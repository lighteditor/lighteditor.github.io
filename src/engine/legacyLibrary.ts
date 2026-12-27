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
