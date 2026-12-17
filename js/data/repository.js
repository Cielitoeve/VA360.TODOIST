'use strict';

/*
 * Único acceso al almacenamiento de datos. La interfaz es asíncrona para poder cambiarla
 * por llamadas a un servidor sin tocar el resto de la app.
 */
const repository = {
  /** Devuelve los datos tal cual se guardaron, o null si es el primer uso. Falla si están dañados. */
  async load() {
    const raw = localStorage.getItem(STORAGE_PREFIX);
    return raw ? JSON.parse(raw) : null;
  },

  async save(data) {
    localStorage.setItem(STORAGE_PREFIX, JSON.stringify(data));
  },

  /** Aparta una copia de lo guardado, sin pisar otra anterior. */
  async setAside(suffix) {
    const raw = localStorage.getItem(STORAGE_PREFIX);
    const key = `${STORAGE_PREFIX}-${suffix}`;
    const previous = localStorage.getItem(key);
    if (!raw || previous === raw) return;
    localStorage.setItem(previous === null ? key : `${key}-${Date.now()}`, raw);
  },

  /** Hay datos dañados apartados que alguien podría querer recuperar. */
  async hasDamagedData() {
    return Object.keys(localStorage).some(key => key.startsWith(`${STORAGE_PREFIX}-dañado`));
  },

  /** Avisa de los cambios hechos en otra pestaña. */
  onExternalChange(listener) {
    addEventListener('storage', event => { if (event.key === STORAGE_PREFIX || event.key === null) listener(); });
  },
};

/**
 * Preferencias de este navegador: quién lo usa y cómo agrupa. No forman parte de los datos del equipo.
 * Cada pestaña lee la sesión al abrirse: cambiar de usuario en una no cambia el de las demás, donde puede haber
 * algo a medio escribir que acabaría a nombre de otra persona.
 */
const sessionStore = {
  key: `${STORAGE_PREFIX}-session`,

  load() {
    try {
      const { userId, groupBy } = JSON.parse(localStorage.getItem(this.key)) || {};
      return { userId: String(userId || ''), groupBy: String(groupBy || '') };
    } catch {
      return { userId: '', groupBy: '' };
    }
  },

  /** Guarda solo lo indicado: lo demás puede haberlo cambiado otra pestaña. */
  save(changes) {
    try { localStorage.setItem(this.key, JSON.stringify({ ...this.load(), ...changes })); } catch { /* solo es una preferencia */ }
  },
};
