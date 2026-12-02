// Everything the extension keeps, in one IndexedDB database:
//   kv        "data" -> the merged network (same shape as the old data.json)
//   pending   captures the watcher handed over that haven't been merged yet
//   captures  every raw capture, keyed by its capturedAt, so the data can be rebuilt
//   images    saved profile photos and post images, keyed "avatars/<id>.jpg" or "media/<hash>.jpg"

const DB = "firstdegree";
let db;

function open() {
  return db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const d = req.result;
      d.createObjectStore("kv");
      d.createObjectStore("pending", { autoIncrement: true });
      d.createObjectStore("captures");
      d.createObjectStore("images");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const done = r => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

async function tx(store, mode, fn) {
  const t = (await open()).transaction(store, mode);
  const finished = new Promise((resolve, reject) => { t.oncomplete = resolve; t.onerror = t.onabort = () => reject(t.error); });
  const out = await fn(t.objectStore(store));
  await finished;
  return out;
}

export const get = (store, key) => tx(store, "readonly", s => done(s.get(key)));
export const put = (store, key, value) => tx(store, "readwrite", s => done(key === undefined ? s.put(value) : s.put(value, key)));
export const del = (store, key) => tx(store, "readwrite", s => done(s.delete(key)));
export const keys = store => tx(store, "readonly", s => done(s.getAllKeys()));
export const clear = store => tx(store, "readwrite", s => done(s.clear()));
export async function entries(store) {
  return tx(store, "readonly", async s => {
    const [k, v] = await Promise.all([done(s.getAllKeys()), done(s.getAll())]);
    return k.map((key, i) => [key, v[i]]);
  });
}
