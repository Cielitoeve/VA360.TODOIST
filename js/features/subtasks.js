'use strict';

/* Subtareas. Todo va dentro de un bloque para no compartir nombres con otros scripts. */
{
  /** Subtareas con el formulario de edición abierto. Puede haber varias, para no perder una al abrir otra. */
  const editing = new Set();

  const isEditable = task => can('task.edit', task);
  const countDone = subtasks => subtasks.filter(s => s.doneAt).length;
  const findByFocus = key => $(`[data-focus="${CSS.escape(key)}"]`);

  /* ---------- Edición ---------- */

  function openEditor(id) {
    editing.add(id);
    render();
    const title = findByFocus(`subtask-title-${id}`);
    title?.focus(); // select() no da el foco en todos los navegadores
    title?.select();
  }

  function closeEditor(id) {
    editing.delete(id);
    render();
    findByFocus(`subtask-edit-${id}`)?.focus();
  }

  const readForm = form => ({ title: form.elements.title.value, due: form.elements.due.value });

  async function saveEditor(form, subtask) {
    const values = readForm(form);
    const changed = values.title.trim() !== subtask.title || values.due !== subtask.due;
    if (!changed || await attempt(() => updateSubtask(subtask.id, values))) closeEditor(subtask.id);
  }

  async function submitNew(form, taskId) {
    const values = readForm(form);
    form.reset(); // antes de la acción: si no, el repintado lo recuperaría como borrador
    const added = await attempt(() => addSubtask(taskId, values));
    const title = findByFocus(`subtask-title-new-${taskId}`);
    if (!title) return;
    if (!added) Object.entries(values).forEach(([name, value]) => { title.form.elements[name].value = value; });
    title.focus();
  }

  /** El botón pulsado desaparece con su fila: el foco pasa a la siguiente, a la anterior o al formulario. */
  async function removeSubtask({ id, taskId }) {
    const ids = ofTask('subtasks', taskId).map(s => s.id);
    const index = ids.indexOf(id);
    if (!await attempt(() => deleteSubtask(id))) return;
    const neighbours = [ids[index + 1], ids[index - 1]].map(other => findByFocus(`subtask-edit-${other}`));
    [...neighbours, findByFocus(`subtask-title-new-${taskId}`)].find(Boolean)?.focus();
  }

  /* ---------- Pintado ---------- */

  const icon = path => svg('svg', { class: 'subtask-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: path }));
  const ICONS = {
    edit: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
    remove: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5',
    list: 'M4 6l2 2 3-4M4 16l2 2 3-4M13 7h7M13 17h7',
  };

  /** Título y fecha. `key` distingue cada formulario: el id de la subtarea o `new-` y el de la tarea. */
  const fields = (key, { title = '', due = '' } = {}) => [
    h('input', {
      name: 'title', class: 'subtask-input', value: title, maxlength: 300, required: true,
      placeholder: 'Añadir una subtarea', 'aria-label': title ? 'Título de la subtarea' : 'Nueva subtarea',
      'data-focus': `subtask-title-${key}`, 'data-draft': `subtask-title-${key}`,
    }),
    h('input', {
      name: 'due', type: 'date', value: due, 'aria-label': 'Fecha límite de la subtarea', title: 'Fecha límite',
      'data-focus': `subtask-due-${key}`, 'data-draft': `subtask-due-${key}`,
    }),
  ];

  const newForm = task => h('form', {
    class: 'subtask-form', autocomplete: 'off', 'aria-label': 'Añadir subtarea',
    onsubmit(event) {
      event.preventDefault();
      submitNew(event.currentTarget, task.id);
    },
  },
  ...fields(`new-${task.id}`),
  h('button', { type: 'submit', class: 'btn', 'data-focus': `subtask-add-${task.id}` }, 'Añadir'));

  const editorRow = subtask => h('li', { class: 'subtask', 'data-subtask': subtask.id },
    h('form', {
      class: 'subtask-form', autocomplete: 'off', 'aria-label': `Editar: ${subtask.title}`,
      onsubmit(event) {
        event.preventDefault();
        saveEditor(event.currentTarget, subtask);
      },
      onkeydown: event => { if (event.key === 'Escape') closeEditor(subtask.id); },
    },
    ...fields(subtask.id, subtask),
    h('button', { type: 'submit', class: 'primary', 'data-focus': `subtask-save-${subtask.id}` }, 'Guardar'),
    h('button', {
      type: 'button', class: 'btn', 'data-focus': `subtask-cancel-${subtask.id}`, onclick: () => closeEditor(subtask.id),
    }, 'Cancelar')));

  const iconButton = (subtask, name, label, onclick) => h('button', {
    type: 'button', class: `icon-btn subtask-btn ${name}`, 'data-focus': `subtask-${name}-${subtask.id}`,
    'aria-label': `${label}: ${subtask.title}`, title: label, onclick,
  }, icon(ICONS[name]));

  const subtaskRow = (subtask, editable) => h('li', { class: `subtask${subtask.doneAt ? ' done' : ''}`, 'data-subtask': subtask.id },
    editable
      ? h('label', { class: 'check' }, h('input', {
        type: 'checkbox', checked: !!subtask.doneAt, 'data-focus': `subtask-check-${subtask.id}`,
        'aria-label': `Completar: ${subtask.title}`, onchange: () => attempt(() => toggleSubtask(subtask.id)),
      }))
      : h('span', { class: 'subtask-mark', role: 'img', 'aria-label': subtask.doneAt ? 'Completada' : 'Pendiente' }),
    h('div', { class: 'subtask-body' },
      h('span', { class: 'subtask-title' }, subtask.title),
      subtask.due && h('time', { class: `subtask-due ${dueClass(subtask)}`, datetime: subtask.due }, formatDate(subtask.due))),
    editable && iconButton(subtask, 'edit', 'Editar', () => openEditor(subtask.id)),
    editable && iconButton(subtask, 'remove', 'Eliminar', () => removeSubtask(subtask)));

  function progress(subtasks) {
    const done = countDone(subtasks);
    const text = `${done} de ${subtasks.length}`;
    return h('div', { class: 'subtask-progress' },
      h('div', {
        class: 'subtask-bar', role: 'progressbar', 'aria-label': 'Subtareas completadas', 'aria-valuemin': 0,
        'aria-valuemax': subtasks.length, 'aria-valuenow': done, 'aria-valuetext': text,
        style: `--done:${100 * done / subtasks.length}%`,
      }),
      h('span', { 'aria-hidden': 'true' }, text));
  }

  extend('taskSections', {
    key: 'subtasks', order: 10, title: 'Subtareas',
    render(task) {
      const subtasks = ofTask('subtasks', task.id);
      const editable = isEditable(task);
      if (!editable && !subtasks.length) return null;
      return h('div', { style: `--c:${projectOf(task)?.color || NO_PROJECT_COLOR}` },
        subtasks.length > 0 && progress(subtasks),
        subtasks.length > 0 && h('ul', { class: 'subtasks' },
          ...subtasks.map(s => (editable && editing.has(s.id) ? editorRow(s) : subtaskRow(s, editable)))),
        editable && newForm(task));
    },
  });

  extend('rowMeta', {
    key: 'subtasks', order: 10,
    render(task) {
      const subtasks = ofTask('subtasks', task.id);
      if (!subtasks.length) return null;
      const done = countDone(subtasks);
      const label = `${done} de ${subtasks.length} subtareas completadas`;
      return h('span', { class: 'subtask-count', role: 'img', 'aria-label': label, title: label },
        icon(ICONS.list), `${done}/${subtasks.length}`);
    },
  });

  extend('startup', {
    key: 'subtasks',
    run() {
      // Se escucha después que main.js: si al salir se prefiere seguir en la tarea, el hash ya ha vuelto a ser el suyo.
      let hash = location.hash;
      addEventListener('hashchange', () => {
        if (location.hash !== hash) editing.clear();
        hash = location.hash;
      });
    },
  });
}
