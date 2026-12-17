'use strict';

/* Eventos globales y arranque. Es el último script en cargarse. */

addEventListener('hashchange', () => {
  const leavingTask = loadedTask.id && location.hash !== `#t-${loadedTask.id}`;
  if (leavingTask && hasUnsavedTask()) {
    if (!confirm('Hay cambios sin guardar en la tarea. ¿Salir y descartarlos?')) {
      openTask(loadedTask.id);
      return;
    }
  }
  if (leavingTask) forgetTaskForm();
  const view = currentView();
  // Al volver de una tarea a la lista de la que se salió, la búsqueda sigue como estaba.
  if (view.type === 'page' || (view.type === 'list' && view.key !== lastListKey)) clearSearch();
  render();
  resetQuickAdd();
  if (view.type !== 'list') scrollTo(0, 0);
});

addEventListener('beforeunload', event => { if (hasUnsavedTask()) event.preventDefault(); });

// Cambios hechos en otra pestaña.
async function reload() {
  commits++;
  hideToast();
  if (!await openData()) return;
  render();
  resetQuickAdd();
}
repository.onExternalChange(reload);
sessionStore.onExternalChange(() => {
  session = sessionStore.load();
  hideToast();
  render();
  resetQuickAdd();
});

// Al volver a la pestaña puede haber cambiado el día.
document.addEventListener('visibilitychange', () => { if (state && !document.hidden) render(); });

document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || $('dialog[open]')) return;
  if (event.target.matches('input:not([type=checkbox]), select, textarea')) return;
  const focus = el => { if (el.getClientRects().length) { event.preventDefault(); el.focus(); } };
  if (event.key === 'n' || event.key === 'N') focus(quickAdd.elements.title);
  if (event.key === '/') focus(search);
});

/** Carga los datos. Si no se puede, lo explica en lugar de la app y devuelve false. */
async function openData() {
  try {
    await loadState();
    return true;
  } catch (error) {
    document.body.replaceChildren(h('main', { class: 'empty' },
      h('strong', {}, 'No se han podido abrir los datos'),
      error instanceof NewerVersionError ? error.message : 'Siguen guardados en este navegador y no se han modificado.'));
    document.documentElement.dataset.ready = 'error';
    return false;
  }
}

async function start() {
  if (!await openData()) return;
  render();
  resetQuickAdd();
  document.documentElement.dataset.ready = 'true';
  for (const item of extensions.startup) {
    try { await item.run(); } catch (error) { console.warn(`Falló el arranque de ${item.key}`, error); }
  }
}
start();
