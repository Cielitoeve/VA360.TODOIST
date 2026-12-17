'use strict';

const quickAdd = $('#quick-add');

/** El formulario rápido hereda el contexto: el proyecto abierto, o la fecha de hoy en «Hoy». */
function resetQuickAdd() {
  const view = currentView();
  if (view.type !== 'list') return;
  writeTaskForm(quickAdd, { title: quickAdd.elements.title.value, priority: 0, ...view.defaults?.() });
}

/** Actualiza las opciones sin perder lo que se estuviera rellenando. */
const refreshQuickAdd = () => writeTaskForm(quickAdd, readTaskForm(quickAdd));

quickAdd.addEventListener('submit', async event => {
  event.preventDefault();
  let id;
  if (!await attempt(async () => { id = await createTask(readTaskForm(quickAdd)); })) return;
  const task = byId('tasks', id);
  clearSearch();
  render();
  if (task && !currentView().test?.(task)) {
    notify(`Añadida en ${projectOf(task)?.name || (task.due > today() ? 'Próximas' : task.due ? 'Hoy' : 'Todas')}`);
  }
  quickAdd.elements.title.value = '';
  resetQuickAdd();
  quickAdd.elements.title.focus();
});
