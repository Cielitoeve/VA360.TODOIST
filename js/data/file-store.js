'use strict';

/*
 * Contenido de los adjuntos. Va en IndexedDB porque localStorage solo admite unos 5 MB.
 * Los datos del adjunto (nombre, tipo, tarea…) están en `state.attachments`, con el mismo id.
 */
const fileStore = {
  db: null,

  open() {
    this.db ||= new Promise((resolve, reject) => {
      const request = indexedDB.open(`${STORAGE_PREFIX}-files`, 1);
      request.onupgradeneeded = () => request.result.createObjectStore('files', { keyPath: 'id' });
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); this.db = null; };
        request.result.onclose = () => { this.db = null; }; // el navegador puede cerrarla por su cuenta
        resolve(request.result);
      };
      request.onerror = () => { this.db = null; reject(request.error); };
    });
    return this.db;
  },

  /** Ejecuta una operación y espera a que la transacción quede escrita. */
  async run(mode, operation) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction('files', mode);
      const request = operation(transaction.objectStore('files'));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  },

  put(id, blob) { return this.run('readwrite', files => files.put({ id, blob })); },

  /** Devuelve el Blob, o null si no está en este navegador. */
  async get(id) { return (await this.run('readonly', files => files.get(id)))?.blob || null; },

  delete(id) { return this.run('readwrite', files => files.delete(id)); },

  /** Anota desde cuándo no lo usa ningún adjunto; 0 si vuelve a estar en uso. */
  setOrphanedAt(id, orphanedAt) {
    return this.run('readwrite', files => {
      const request = files.get(id);
      request.onsuccess = () => { if (request.result) files.put({ ...request.result, orphanedAt }); };
      return request;
    });
  },

  /** [{ id, orphanedAt }] de todo lo guardado. */
  async list() {
    const records = await this.run('readonly', files => files.getAll());
    return records.map(({ id, orphanedAt = 0 }) => ({ id, orphanedAt }));
  },
};
