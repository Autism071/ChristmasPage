// 纯前端浏览器 IndexedDB 存储模块：照片与本地音乐全部保存在访客本机，不上传服务器

const DB_NAME = 'aurora_christmas_media_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const STORE_MUSIC = 'music';

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV);
        }
        if (!db.objectStoreNames.contains(STORE_MUSIC)) {
          db.createObjectStore(STORE_MUSIC, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('IndexedDB 打开失败，将仅在当前会话生效:', req.error);
        resolve(null);
      };
    } catch (err) {
      console.warn('IndexedDB 不可用:', err);
      resolve(null);
    }
  });

  return dbPromise;
}

function runTx(storeName, mode, executor) {
  return openDB().then(
    (db) =>
      new Promise((resolve) => {
        if (!db) {
          resolve(null);
          return;
        }
        try {
          const tx = db.transaction(storeName, mode);
          const store = tx.objectStore(storeName);
          const result = executor(store, tx);
          tx.oncomplete = () => resolve(result?._value !== undefined ? result._value : true);
          tx.onerror = () => {
            console.warn(`IndexedDB 事务失败 (${storeName}):`, tx.error);
            resolve(null);
          };
        } catch (err) {
          console.warn(`IndexedDB 执行异常 (${storeName}):`, err);
          resolve(null);
        }
      })
  );
}

// ---------- 照片本地持久化 ----------
// 每条记录：{ id, title, src?: string, blob?: Blob }
export async function saveLocalPhotos(photos) {
  const records = (photos || []).map((p) => ({
    id: p.id,
    title: p.title || '',
    src: p.blob ? '' : p.src || '',
    blob: p.blob || null,
  }));

  const ok = await runTx(STORE_KV, 'readwrite', (store) => {
    store.put(records, 'photos');
  });
  return Boolean(ok);
}

export async function loadLocalPhotos() {
  const box = { _value: null };
  await runTx(STORE_KV, 'readonly', (store) => {
    const req = store.get('photos');
    req.onsuccess = () => {
      box._value = Array.isArray(req.result) ? req.result : null;
    };
    return box;
  });

  if (!box._value || box._value.length === 0) return null;

  return box._value
    .map((item) => {
      if (item.blob instanceof Blob) {
        return {
          id: item.id,
          title: item.title || '',
          blob: item.blob,
          src: URL.createObjectURL(item.blob),
          isObjectUrl: true,
        };
      }
      if (item.src) {
        return {
          id: item.id,
          title: item.title || '',
          src: item.src,
        };
      }
      return null;
    })
    .filter(Boolean);
}

export async function clearLocalPhotos() {
  await runTx(STORE_KV, 'readwrite', (store) => {
    store.delete('photos');
  });
}

// ---------- 本地音乐持久化 ----------
// 每条记录：{ id, title, blob: Blob, createdAt: number }
export async function saveLocalMusicTrack(trackRecord) {
  const ok = await runTx(STORE_MUSIC, 'readwrite', (store) => {
    store.put({
      id: trackRecord.id,
      title: trackRecord.title,
      blob: trackRecord.blob,
      createdAt: trackRecord.createdAt || Date.now(),
    });
  });
  return Boolean(ok);
}

export async function loadLocalMusicTracks() {
  const box = { _value: [] };
  await runTx(STORE_MUSIC, 'readonly', (store) => {
    const req = store.getAll();
    req.onsuccess = () => {
      box._value = Array.isArray(req.result) ? req.result : [];
    };
    return box;
  });

  return (box._value || [])
    .filter((item) => item && item.blob instanceof Blob)
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .map((item) => ({
      id: item.id,
      title: item.title,
      type: 'audio',
      src: URL.createObjectURL(item.blob),
      isUploaded: true,
      isObjectUrl: true,
    }));
}

export async function deleteLocalMusicTrack(id) {
  await runTx(STORE_MUSIC, 'readwrite', (store) => {
    store.delete(id);
  });
}

export async function clearLocalMusicTracks() {
  await runTx(STORE_MUSIC, 'readwrite', (store) => {
    store.clear();
  });
}

export async function clearAllLocalMedia() {
  await Promise.all([clearLocalPhotos(), clearLocalMusicTracks()]);
}
