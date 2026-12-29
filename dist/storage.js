// Originals are immutable blobs in a separate store. A batch and its image
// changes commit together, so a cancelled transaction cannot orphan images.
const dbName = 'piaoce-local-1'
const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
export async function openStore() {
  const req = indexedDB.open(dbName, 1)
  req.onupgradeneeded = () => {
    req.result.createObjectStore('batches', { keyPath: 'id' })
    req.result.createObjectStore('images')
  }
  const db = await request(req)
  db.onversionchange = () => db.close()
  function write(change) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['batches', 'images'], 'readwrite')
      tx.oncomplete = resolve
      tx.onabort = () => reject(tx.error || new Error('存储失败'))
      change(tx.objectStore('batches'), tx.objectStore('images'))
    })
  }
  return {
    batches: () =>
      request(db.transaction('batches').objectStore('batches').getAll()),
    get: (id) =>
      request(db.transaction('images').objectStore('images').get(id)),
    save: (batch, add = [], remove = []) =>
      write((bs, imgs) => {
        for (const id of remove) imgs.delete(id)
        for (const [id, file] of add) imgs.put(file, id)
        bs.put(batch)
      }),
    remove: (batch) =>
      write((bs, imgs) => {
        bs.delete(batch.id)
        for (const doc of batch.docs) imgs.delete(doc.id)
      }),
    clear: () =>
      write((bs, imgs) => {
        bs.clear()
        imgs.clear()
      }),
    close: () => db.close(),
  }
}
export function newBatch(name, sample = false) {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    name,
    sample,
    docs: [],
    log: [],
    created: now,
    updated: now,
  }
}
