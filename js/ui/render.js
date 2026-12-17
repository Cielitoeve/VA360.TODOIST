'use strict';

/** Repinta toda la interfaz a partir del estado, conservando el foco y lo que se estuviera escribiendo. */
function render() {
  const restore = rememberInputs();
  const view = currentView();
  if (view.type === 'list') lastListKey = view.key;

  renderSidebar(view);
  $('#list-page').hidden = view.type !== 'list';
  $('#task-page').hidden = view.type !== 'task';
  $('#custom-page').hidden = view.type !== 'page';
  if (view.type === 'list') renderListPage(view);
  if (view.type === 'task') renderTaskPage(view);
  $('#custom-page').replaceChildren(...(view.type === 'page' ? [view.render()] : []));
  document.title = `${view.name} · Tareas`;

  restore();
}

function rememberInputs() {
  const active = document.activeElement;
  const focusKey = active?.dataset.focus;
  // Algunos campos (fechas, casillas) no tienen selección y devuelven null o fallan.
  let selection = null;
  try { selection = [active.selectionStart, active.selectionEnd]; } catch { /* sin selección */ }
  const drafts = [...document.querySelectorAll('[data-draft]')].filter(isEdited).map(el => [el.dataset.draft, el.value]);

  return () => {
    for (const [key, value] of drafts) {
      const el = $(`[data-draft="${CSS.escape(key)}"]`);
      if (el) el.value = value;
    }
    if (!focusKey) return;
    const el = $(`[data-focus="${CSS.escape(focusKey)}"]`);
    if (!el || el === document.activeElement) return;
    el.focus();
    if (selection?.[0] != null) try { el.setSelectionRange(...selection); } catch { /* sin selección */ }
  };
}

/* ---------- Cambios sin guardar ---------- */

const editedDrafts = () => [...document.querySelectorAll('[data-draft]')].filter(isEdited);
/** Hay algo a medias en el formulario de la tarea o en un campo con data-draft. */
const hasUnsavedWork = () => hasUnsavedTask() || editedDrafts().length > 0;
/** Lo descarta; hay que llamar después a render(). */
function discardUnsavedWork() {
  forgetTaskForm();
  for (const el of editedDrafts()) el.removeAttribute('data-draft');
}

const isEdited = el => (el.options
  ? [...el.options].some(o => o.selected !== o.defaultSelected)
  : el.value !== el.defaultValue);
