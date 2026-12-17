'use strict';

/* Asignación de tareas. Todo va dentro de un bloque para no compartir nombres con otros scripts. */
{
  const assigneeOf = task => byId('users', task.assigneeId);
  const isMe = user => user.id === currentUser().id;
  const labelOf = user => (isMe(user) ? `${user.name} (yo)` : user.name);
  const canClaim = task => !task.doneAt && !assigneeOf(task) && can('task.edit', task);

  /** Asigna una tarea libre y lo confirma. Devuelve false si no se ha podido. */
  async function assign(task, user) {
    // Con el diálogo abierto, otra pestaña puede haberla asignado, completado o borrado.
    const current = byId('tasks', task.id);
    if (!current || !canClaim(current)) {
      toast('Esta tarea ya no está disponible para asignar.');
      return false;
    }
    if (!await attempt(() => assignTask(task.id, user.id))) return false;
    notify(`Asignada a ${user.name}`);
    return true;
  }

  /* ---------- Campo «Responsable» ---------- */

  /**
   * Responsable que se vació al elegir un proyecto al que no tiene acceso; se recupera si se vuelve
   * a uno donde sí vale. Solo tiene valor mientras se atiende el cambio de proyecto.
   */
  let displaced = '';
  for (const form of [quickAdd, taskForm]) {
    const onProjectChange = (listener, capture) => form.addEventListener('change', event => {
      if (event.target === form.elements.projectId) listener();
    }, capture);
    onProjectChange(() => { displaced = form.elements.assigneeId.dataset.displaced || ''; }, true);
    onProjectChange(() => { displaced = ''; }, false);
  }

  extend('taskFields', {
    key: 'assigneeId', order: 10, label: 'Responsable',
    create({ form, projectId, value }) {
      const wanted = value || displaced;
      const users = assignableUsers(projectId);
      const options = users.map(user => h('option', { value: user.id }, labelOf(user)));
      // Quien completó una tarea puede haber perdido el acceso después: se sigue mostrando mientras
      // no se cambie, para que el formulario no diga que la tarea está sin asignar.
      const task = form === taskForm ? currentView().task : null;
      const isSaved = wanted && task?.assigneeId === wanted && task.projectId === projectId;
      if (isSaved && !users.some(user => user.id === wanted)) {
        options.push(h('option', { value: wanted }, `${assigneeOf(task).name} (sin acceso)`));
      }
      const select = h('select', {
        'data-focus': form === taskForm ? 'task-assignee' : 'quick-assignee', onchange: () => { delete select.dataset.displaced; },
      }, h('option', { value: '' }, 'Sin asignar'), ...options);
      select.value = wanted;
      if (select.selectedIndex < 0) {
        select.value = '';
        select.dataset.displaced = wanted;
      }
      return select;
    },
  });

  /* ---------- Lista ---------- */

  extend('rowMeta', {
    key: 'assignee', order: 10,
    render(task) {
      const user = assigneeOf(task);
      return user && h('span', { class: 'assign-person' }, avatar(user), h('span', { class: 'assign-name' }, user.name));
    },
  });

  extend('rowActions', {
    key: 'assign', order: 10,
    render(task) {
      if (!canClaim(task)) return null;
      const others = assignableUsers(task.projectId).filter(user => !isMe(user));
      return h('div', { class: 'assign-actions' },
        h('button', {
          type: 'button', class: 'assign-btn', 'data-focus': `assign-me-${task.id}`,
          'aria-label': `Asignármela: ${task.title}`, onclick: () => assignFromList(task, currentUser()),
        }, 'Asignármela'),
        others.length > 0 && h('button', {
          type: 'button', class: 'assign-btn assign-other', 'data-focus': `assign-other-${task.id}`,
          'aria-label': `Asignar a otra persona: ${task.title}`, 'aria-haspopup': 'dialog', title: 'Asignar a otra persona',
          onclick: () => openAssignDialog(task, others),
        }, personIcon()));
    },
  });

  /** Al asignarla desaparecen los botones, y quizá la fila: el foco pasa a la tarea, a la que ocupa su lugar o a la vista. */
  async function assignFromList(task, user) {
    const index = [...document.querySelectorAll('#list .task')].findIndex(row => row.dataset.task === task.id);
    if (!await assign(task, user) || document.activeElement !== document.body) return;
    const bodies = [...document.querySelectorAll('#list .task-body')];
    const same = bodies.find(body => body.dataset.focus === `task-${task.id}`);
    (same || bodies[index] || bodies.at(-1) || $('.nav [aria-current]'))?.focus();
  }

  // Es un diálogo y no un <select> porque, con el teclado, un <select> cerrado cambia de valor
  // (y asignaría la tarea) con solo pulsar una flecha.
  function openAssignDialog(task, users) {
    const choose = user => {
      dialog.close();
      assignFromList(task, user);
    };
    const dialog = h('dialog', { class: 'assign-dialog', 'aria-labelledby': 'assign-dialog-title', onclose: () => dialog.remove() },
      h('h2', { id: 'assign-dialog-title' }, 'Asignar tarea'),
      h('p', { class: 'assign-task' }, task.title),
      h('ul', { class: 'assign-people' }, ...users.map(user => h('li', {},
        h('button', { type: 'button', 'data-user': user.id, onclick: () => choose(user) },
          avatar(user), h('span', { class: 'assign-name' }, user.name))))),
      h('footer', {}, h('span', { class: 'spacer' }), h('button', { type: 'button', onclick: () => dialog.close() }, 'Cancelar')));
    document.body.append(dialog);
    dialog.showModal();
  }

  const personIcon = () => svg('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' },
    svg('circle', { cx: 8, cy: 6.5, r: 3.2 }),
    svg('path', { d: 'M2 16.5c.4-3.3 2.8-5 6-5s5.6 1.7 6 5M16 5.5v5M13.5 8h5' }));

  /* ---------- Pantalla de tarea ---------- */

  extend('taskActions', {
    key: 'assign-me', order: 20,
    render: task => canClaim(task) && h('button', {
      type: 'button', class: 'btn', 'data-focus': 'task-assign-me', onclick: () => assignFromPage(task),
    }, 'Asignármela'),
  });

  async function assignFromPage(task) {
    const user = currentUser();
    if (!await assign(task, user) || loadedTask.id !== task.id) return;
    // Con otros cambios sin guardar el formulario no se recarga: se actualiza solo este campo, que ya está guardado.
    const field = taskForm.elements.assigneeId;
    field.value = loadedTask.values.assigneeId = user.id;
    updateSaveButton();
    field.focus();
  }

  /* ---------- Vistas y agrupación ---------- */

  extend('views', {
    key: 'asignadas-a-mi', order: 40, name: 'Asignadas a mí',
    visible: () => can('task.create', ''), // la misma regla que decide a quién se le puede asignar
    test: task => !task.doneAt && task.assigneeId === currentUser().id,
    defaults: () => ({ assigneeId: currentUser().id }),
  });
  extend('views', {
    key: 'sin-asignar', order: 50, name: 'Sin asignar',
    test: task => !task.doneAt && !assigneeOf(task),
  });

  extend('groupings', {
    key: 'assignee', order: 40, name: 'Por responsable',
    groupOf(task) {
      const user = assigneeOf(task);
      if (!user) return { order: Infinity, name: 'Sin asignar', color: NO_PROJECT_COLOR };
      return { order: isMe(user) ? -1 : state.users.indexOf(user), name: labelOf(user), color: user.color };
    },
  });
}
