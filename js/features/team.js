'use strict';

/* Usuarios y sesión. Todo va dentro de un bloque para no compartir nombres con otros scripts. */
{
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  const usersWhere = active => state.users.filter(u => u.active === active).sort(byName);

  /* ---------- Usuario actual ---------- */

  extend('sidebarSections', {
    key: 'team-current', order: 10,
    render() {
      const user = currentUser();
      const users = usersWhere(true);
      const canSwitch = users.length > 1;
      return h('div', { class: `team-current${canSwitch ? ' team-switch' : ''}` },
        avatar(user),
        h('span', { class: 'team-who' },
          h('span', { class: 'team-name', title: user.name }, user.name),
          h('span', { class: 'team-role-name' }, ROLES[user.role].name)),
        // El selector es transparente y cubre la tarjeta entera: se pulsa en cualquier parte.
        canSwitch && h('select', { 'aria-label': 'Cambiar de usuario', 'data-focus': 'team-switch', onchange: switchUser },
          ...users.map(u => h('option', { value: u.id, selected: u.id === user.id }, `${u.name} · ${ROLES[u.role].name}`))));
    },
  });

  async function switchUser({ target }) {
    const drafts = [...document.querySelectorAll('[data-draft]')];
    const newTitle = quickAdd.elements.title;
    if ((hasUnsavedTask() || newTitle.value.trim() || drafts.some(isEdited))
      && !confirm('Hay cambios sin guardar. ¿Cambiar de usuario y descartarlos?')) {
      target.value = currentUser().id;
      return;
    }
    // Lo que una persona dejó a medias no debe acabar guardado a nombre de otra.
    forgetTaskForm();
    newTitle.value = '';
    for (const el of drafts) el.removeAttribute('data-draft');
    if (!await attempt(() => setCurrentUser(target.value))) render();
  }

  /* ---------- Pantalla «Equipo» ---------- */

  extend('pages', {
    key: 'equipo', name: 'Equipo',
    visible: () => can('users.manage'),
    render() {
      const inactive = usersWhere(false);
      return h('div', { class: 'team-page' },
        h('header', { class: 'top' },
          h('div', { class: 'heading' }, h('h1', {}, 'Equipo')),
          h('button', { type: 'button', class: 'primary', 'data-focus': 'team-new', onclick: () => openUserDialog() }, 'Nuevo usuario')),
        h('p', { class: 'team-notice' },
          'El equipo y los datos viven solo en este navegador. Los roles sirven para organizarse, pero no protegen los datos: cualquiera que lo use puede cambiar de usuario.'),
        userList(usersWhere(true), 'Usuarios activos'),
        inactive.length > 0 && h('section', { class: 'team-inactive' },
          h('h2', {}, 'Inactivos'),
          h('p', {}, 'No pueden usar la aplicación ni tener tareas pendientes. Se conservan para saber quién hizo cada cosa.'),
          userList(inactive, 'Usuarios inactivos')));
    },
  });

  const userList = (users, label) => h('ul', { class: 'team-list', 'aria-label': label }, ...users.map(userRow));

  function userRow(user) {
    const role = ROLES[user.role];
    const isMe = user.id === currentUser().id;
    const projects = visibleProjects().filter(p => p.memberIds.includes(user.id)).length;
    return h('li', { class: 'team-user', 'data-user': user.id },
      avatar(user),
      h('div', { class: 'team-info' },
        h('div', { class: 'team-title' },
          h('strong', {}, user.name),
          h('span', { class: 'team-badge' }, role.name),
          isMe && h('span', { class: 'team-me' }, 'Eres tú')),
        h('p', {}, role.description),
        h('p', {}, projects ? `Participa en ${plural(projects, 'proyecto', 'proyectos')}` : 'No participa en ningún proyecto')),
      h('div', { class: 'team-actions' },
        h('button', {
          type: 'button', class: 'btn', 'data-focus': `team-edit-${user.id}`, 'aria-label': `Editar a ${user.name}`,
          onclick: () => openUserDialog(user),
        }, 'Editar'),
        // Nadie puede desactivarse a sí mismo: no se ofrece un botón que siempre fallaría.
        !isMe && h('button', {
          type: 'button', class: 'btn', 'data-focus': `team-active-${user.id}`,
          'aria-label': `${user.active ? 'Desactivar' : 'Reactivar'} a ${user.name}`, onclick: () => toggleActive(user),
        }, user.active ? 'Desactivar' : 'Reactivar')));
  }

  async function toggleActive(user) {
    const changes = { active: !user.active };
    if (confirmReleasedTasks(user, changes)) await attempt(() => updateUser(user.id, changes));
  }

  /** Pregunta antes de un cambio de acceso que dejaría sin asignar tareas pendientes de esa persona. */
  function confirmReleasedTasks(user, changes) {
    const next = { ...user, ...changes };
    const released = visibleTasks().filter(t =>
      !t.doneAt && t.assigneeId === user.id && !can('task.create', t.projectId, next)).length;
    return !released || confirm(released === 1
      ? `${user.name} tiene una tarea pendiente que quedará sin asignar. ¿Continuar?`
      : `${user.name} tiene ${released} tareas pendientes que quedarán sin asignar. ¿Continuar?`);
  }

  /* ---------- Alta y edición ---------- */

  /** El diálogo cuelga de <body>, fuera de lo que regenera render(), y se crea de nuevo cada vez que se abre. */
  function openUserDialog(user = null) {
    const error = h('p', { class: 'team-error', role: 'alert' });
    const form = h('form', { autocomplete: 'off', onsubmit: submit },
      h('h2', { id: 'team-dialog-title' }, user ? 'Editar usuario' : 'Nuevo usuario'),
      h('label', {}, 'Nombre', h('input', { name: 'name', maxlength: 60, required: true, value: user?.name })),
      h('fieldset', {},
        h('legend', {}, 'Color'),
        h('div', { class: 'swatches' }, ...Object.entries(COLORS).map(([value, name]) =>
          h('input', { type: 'radio', name: 'color', value, style: `--c:${value}`, 'aria-label': name, title: name })))),
      h('fieldset', {},
        h('legend', {}, 'Rol'),
        h('div', { class: 'team-roles' }, ...Object.entries(ROLES).map(([value, role]) =>
          h('label', { class: 'team-role' },
            h('input', { type: 'radio', name: 'role', value }),
            h('span', {}, h('strong', {}, role.name), h('span', {}, role.description)))))),
      error,
      h('footer', {},
        h('span', { class: 'spacer' }),
        h('button', { type: 'button', onclick: () => dialog.close() }, 'Cancelar'),
        h('button', { type: 'submit', class: 'primary' }, 'Guardar')));
    const dialog = h('dialog', { id: 'team-dialog', 'aria-labelledby': 'team-dialog-title', onclose }, form);
    form.elements.color.value = user?.color || unusedColor();
    form.elements.role.value = user?.role || 'member';
    document.body.append(dialog);
    dialog.showModal();

    async function submit(event) {
      event.preventDefault();
      const { name, color, role } = form.elements;
      const values = { name: name.value, color: color.value, role: role.value };
      // Solo lo modificado, para no pisar lo que se haya cambiado en otra pestaña.
      const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) => value !== user?.[key]));
      if (user && !confirmReleasedTasks(byId('users', user.id) || user, changes)) return;
      error.textContent = '';
      const saved = await attempt(async () => {
        try {
          await (user ? updateUser(user.id, changes) : createUser(changes));
        } catch (e) {
          // El aviso al pie queda detrás del diálogo, así que el motivo se repite dentro.
          if (e instanceof ActionError) error.textContent = e.message;
          throw e;
        }
      });
      if (!saved) return;
      dialog.close();
      resetQuickAdd(); // si ha dejado de ser administrador, ahora se ve la lista
    }

    function onclose() {
      dialog.remove();
      // El botón que lo abrió puede haberse regenerado, y entonces el navegador no le devuelve el foco.
      $(`[data-focus="${CSS.escape(user ? `team-edit-${user.id}` : 'team-new')}"]`)?.focus();
    }
  }

  function unusedColor() {
    const used = new Set(state.users.map(u => u.color));
    const colors = Object.keys(COLORS);
    return colors.find(c => !used.has(c)) || colors[state.users.length % colors.length];
  }
}
