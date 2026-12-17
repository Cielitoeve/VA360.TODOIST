'use strict';

/*
 * Estado en memoria. Solo lo cambian las acciones de actions.js, siempre con commit().
 */
let state = null;
let session = { userId: '', groupBy: '' };
let commits = 0;
let saveFailed = false;

/** Aplica un cambio, repinta y guarda. Con `undoMessage` ofrece deshacerlo. */
async function commit(change, undoMessage) {
  const before = JSON.stringify(state);
  const number = ++commits;
  change(state);
  hideToast(); // un "deshacer" anterior revertiría también este cambio
  render();
  const saved = await save();
  if (saved && undoMessage && number === commits) {
    toast(undoMessage, () => {
      commits++;
      state = JSON.parse(before);
      save();
      render();
      resetQuickAdd();
    });
  }
}

async function save() {
  try {
    await repository.save(state);
    saveFailed = false;
    return true;
  } catch {
    saveFailed = true;
    toast('No se ha podido guardar. Exporta una copia para no perder los cambios.');
    return false;
  }
}

/** Aviso de que algo ha ido bien. Se calla si no se ha podido guardar, para no tapar ese error. */
function notify(message) {
  if (!saveFailed) toast(message);
}

async function loadState() {
  let raw = null;
  try {
    raw = await repository.load();
    if (raw) state = normalize(raw);
  } catch (error) {
    if (error instanceof NewerVersionError) throw error;
    // No perder lo que hubiera: se aparta antes de empezar de cero.
    await repository.setAside('dañado');
    raw = null;
  }
  if (raw?.version === SCHEMA_VERSION) return;

  // Primer uso o datos antiguos: se guardan ya, para que los ids nuevos no cambien al recargar.
  if (raw) {
    if (raw.groupBy && !sessionStore.load().groupBy) sessionStore.save({ groupBy: String(raw.groupBy) });
    try { await repository.setAside('respaldo-v1'); } catch { /* sin espacio: la migración no pierde datos */ }
  } else {
    state = initialData();
  }
  await save();
}

/** Al abrir la pestaña. Fija quién la usa, para que no cambie por lo que se haga en otra. */
function loadSession() {
  session = sessionStore.load();
  session.userId = currentUser().id;
}

/* ---------- Consultas ---------- */

const byId = (collection, id) => state[collection].find(row => row.id === id) || null;
const projectOf = task => byId('projects', task.projectId);
/** Filas de 'subtasks', 'comments' o 'attachments' de una tarea, en el orden en que se crearon. */
const ofTask = (collection, taskId) => state[collection].filter(row => row.taskId === taskId);
/** Sin inicio de sesión real: si el usuario elegido ya no está activo, se usa un administrador. */
const currentUser = () =>
  state.users.find(u => u.id === session.userId && u.active) || state.users.find(u => u.active && u.role === 'admin');
