// Banco local (IndexedDB): visitas e mídias (fotos/áudios) ficam no próprio aparelho.
const DB = (() => {
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open('visitas-vivir', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains('visitas')) db.createObjectStore('visitas', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('midias')) {
          const m = db.createObjectStore('midias', { keyPath: 'id' });
          m.createIndex('visitId', 'visitId');
        }
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return open().then(db => new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const s = t.objectStore(store);
      let out;
      Promise.resolve(fn(s)).then(v => { out = v; });
      t.oncomplete = () => res(out);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    }));
  }
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  return {
    putVisita: v => tx('visitas', 'readwrite', s => { s.put(v); }),
    getVisita: id => tx('visitas', 'readonly', s => req(s.get(id))),
    listVisitas: () => tx('visitas', 'readonly', s => req(s.getAll())),
    delVisita: id => open().then(db => new Promise((res, rej) => {
      const t = db.transaction(['visitas', 'midias'], 'readwrite');
      t.objectStore('visitas').delete(id);
      const idx = t.objectStore('midias').index('visitId');
      idx.openCursor(IDBKeyRange.only(id)).onsuccess = e => {
        const c = e.target.result; if (c) { c.delete(); c.continue(); }
      };
      t.oncomplete = res; t.onerror = () => rej(t.error);
    })),
    putMidia: m => tx('midias', 'readwrite', s => { s.put(m); }),
    getMidia: id => tx('midias', 'readonly', s => req(s.get(id))),
    delMidia: id => tx('midias', 'readwrite', s => { s.delete(id); }),
    midiasDaVisita: visitId => tx('midias', 'readonly', s => req(s.index('visitId').getAll(IDBKeyRange.only(visitId)))),
    allMidias: () => tx('midias', 'readonly', s => req(s.getAll()))
  };
})();
