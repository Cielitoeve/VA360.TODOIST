'use strict';

/* Acceso a proyectos. Todo va dentro de un bloque para no compartir nombres con otros scripts. */
{
  const MAX_AVATARS = 5;
  const listNames = new Intl.ListFormat('es');

  /** Usuarios activos por orden alfabético; los administradores al final, porque su acceso no se elige. */
  const activeUsers = () => state.users.filter(u => u.active)
    .sort((a, b) => isAdmin(a) - isAdmin(b) || a.name.localeCompare(b.name, 'es'));

  /* ---------- Diálogo de proyecto ---------- */

  /** En un proyecto nuevo entra quien lo crea. */
  const membersOf = project => project?.memberIds ?? [currentUser().id];

  function memberOption(user, members) {
    const admin = isAdmin(user);
    return h('li', {},
      h('label', { class: 'access-option' },
        h('input', { type: 'checkbox', value: user.id, checked: admin || members.includes(user.id), disabled: admin }),
        avatar(user),
        h('span', { class: 'access-name' }, user.name),
        h('span', { class: 'access-role' }, ROLES[user.role].name)));
  }

  function renderMembers(project) {
    const members = membersOf(project);
    return h('fieldset', { class: 'access-members', 'data-project': project?.id, 'aria-describedby': 'access-hint' },
      h('legend', {}, 'Quién puede verlo'),
      h('ul', { class: 'access-list' }, ...activeUsers().map(user => memberOption(user, members))),
      h('p', { id: 'access-hint', class: 'access-hint' }, 'Los administradores ven siempre todos los proyectos.'));
  }

  /**
   * Aplica solo las casillas cambiadas a los miembros actuales. Así se conservan los que no se
   * pueden elegir (inactivos y administradores) y lo que se haya cambiado en otra pestaña.
   */
  function readMembers(node) {
    const members = new Set(membersOf(byId('projects', node.dataset.project)));
    for (const input of node.querySelectorAll('input')) {
      if (input.checked === input.defaultChecked) continue;
      if (input.checked) members.add(input.value);
      else members.delete(input.value);
    }
    return { memberIds: [...members] };
  }

  function confirmRemovals(project, { memberIds }) {
    const losesAccess = user =>
      can('project.view', project, user) && !can('project.view', { ...project, memberIds }, user);
    const affected = activeUsers().filter(losesAccess).map(user => ({
      name: user.name,
      count: state.tasks.filter(t => !t.doneAt && t.projectId === project.id && t.assigneeId === user.id).length,
    })).filter(({ count }) => count);
    if (!affected.length) return true;

    const lines = affected.map(({ name, count }) => `• ${name}: ${count} ${count === 1 ? 'tarea pendiente' : 'tareas pendientes'}`);
    return confirm(`Al perder el acceso al proyecto, sus tareas quedarán sin asignar:\n\n${lines.join('\n')}\n\n¿Continuar?`);
  }

  extend('projectSections', { key: 'access', order: 50, render: renderMembers, read: readMembers, confirm: confirmRemovals });

  /* ---------- Cabecera del proyecto ---------- */

  function renderPeople(project) {
    const people = activeUsers().filter(user => can('project.view', project, user));
    const hidden = people.slice(MAX_AVATARS);
    return h('span', { class: 'access-people', role: 'img', 'aria-label': `Con acceso: ${listNames.format(people.map(u => u.name))}` },
      ...people.slice(0, MAX_AVATARS).map(avatar),
      hidden.length > 0 && h('span', { class: 'access-more', title: listNames.format(hidden.map(u => u.name)) }, `+${hidden.length}`));
  }

  extend('headingExtras', {
    key: 'access', order: 50,
    render: ({ project }) => project && h('div', { class: 'access-heading' },
      renderPeople(project),
      !can('task.create', project.id) && h('span', { class: 'access-readonly' }, 'Solo lectura')),
  });
}
