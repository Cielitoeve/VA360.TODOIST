'use strict';

/*
 * Pantalla de una tarea (#t-<id>). Los datos propios se editan en un formulario fijo con
 * «Guardar»; debajo van las secciones de las extensiones, que guardan por su cuenta.
 */
const taskForm = $('#task-form');
/** Tarea cargada en el formulario y valores con los que se cargó, para saber si hay cambios sin guardar. */
let loadedTask = { id: null, values: {} };

const openTask = id => { location.hash = `t-${id}`; };
const closeTask = () => { location.hash = lastListKey; };

/** Solo los campos modificados: así no se pisa lo que haya cambiado otra persona en los demás. */
function taskFormChanges() {
  if (!loadedTask.id) return {};
  return Object.fromEntries(Object.entries(readTaskForm(taskForm)).filter(([key, value]) => value !== loadedTask.values[key]));
}
const hasUnsavedTask = () => Object.keys(taskFormChanges()).length > 0;
function forgetTaskForm() { loadedTask = { id: null, values: {} }; }

function renderTaskPage({ task }) {
  $('#task-missing').hidden = !!task;
  $('#task-content').hidden = !task;
  $('#task-back').href = `#${lastListKey}`;
  if (!task) {
    forgetTaskForm();
    $('#task-actions').replaceChildren();
    $('#task-sections').replaceChildren();
    return;
  }

  const editable = can('task.edit', task);
  if (loadedTask.id !== task.id || !editable || !hasUnsavedTask()) {
    writeTaskForm(taskForm, task);
    loadedTask = { id: task.id, values: readTaskForm(taskForm) };
  }
  $('fieldset', taskForm).disabled = !editable;
  $('footer', taskForm).hidden = !editable;
  updateSaveButton();

  const creator = byId('users', task.createdBy);
  $('#task-info').textContent = [
    `Creada${creator ? ` por ${creator.name}` : ''}: ${formatDateTime(task.createdAt)}`,
    task.doneAt && `Completada: ${formatDateTime(task.doneAt)}`,
  ].filter(Boolean).join(' · ');
  $('#task-actions').replaceChildren(...renderExtensions('taskActions', task));
  $('#task-sections').replaceChildren(...extensions.taskSections.map(section => {
    const content = section.render(task);
    return content && h('section', { class: 'task-section', 'data-section': section.key, 'aria-label': section.title },
      h('h2', {}, section.title), content);
  }).filter(Boolean));
}

function updateSaveButton() {
  const changed = hasUnsavedTask();
  $('[type=submit]', taskForm).disabled = !changed;
  $('[data-discard]', taskForm).hidden = !changed;
}
for (const type of ['input', 'change']) taskForm.addEventListener(type, updateSaveButton);

taskForm.addEventListener('submit', async event => {
  event.preventDefault();
  const { id } = loadedTask;
  const changes = taskFormChanges();
  const losesSight = changes.projectId === undefined && !can('task.view', { ...byId('tasks', id), ...changes });
  if (losesSight && !confirm('Sin proyecto, esta tarea solo la ven quien la creó, su responsable y los administradores. Con este cambio dejarás de verla. ¿Continuar?')) return;
  if (!await attempt(() => updateTask(id, changes))) return;
  forgetTaskForm();
  if (losesSight) closeTask();
  else render();
  notify('Cambios guardados');
});
$('[data-discard]', taskForm).addEventListener('click', () => {
  forgetTaskForm();
  render();
  taskForm.elements.title.focus();
});

extend('taskActions', {
  key: 'toggle', order: 10,
  render: task => can('task.edit', task) && h('button', {
    type: 'button', class: 'btn', 'data-focus': 'task-toggle', onclick: () => attempt(() => toggleTask(task.id)),
  }, task.doneAt ? 'Reabrir' : 'Completar'),
});
extend('taskActions', {
  key: 'delete', order: 900,
  render: task => can('task.edit', task) && h('button', {
    type: 'button', class: 'btn danger', 'data-focus': 'task-delete',
    async onclick() {
      if (!await attempt(() => deleteTask(task.id))) return;
      forgetTaskForm();
      closeTask();
    },
  }, 'Eliminar'),
});
