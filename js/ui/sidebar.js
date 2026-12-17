'use strict';

function renderSidebar(view) {
  const tasks = visibleTasks();
  const link = (key, name, count, mark) =>
    h('a', {
      href: `#${key}`, onclick: leaveSearch, 'data-focus': `nav-${key}`,
      'aria-current': !(query && view.type === 'list') && view.key === key && 'page',
    },
      mark,
      h('span', { class: 'name', title: name }, name),
      count > 0 && h('span', { class: 'count' }, count));

  $('#sidebar-extra').replaceChildren(...renderExtensions('sidebarSections'));
  $('#views').replaceChildren(
    ...extensions.views.filter(isVisible).map(v => link(v.key, v.name, v.count === false ? 0 : tasks.filter(v.test).length)),
    ...extensions.pages.filter(isVisible).map(p => link(p.key, p.name, 0)));
  const projects = visibleProjects();
  $('#projects').replaceChildren(...projects.map(p =>
    link(`p-${p.id}`, p.name, tasks.filter(t => !t.doneAt && t.projectId === p.id).length, projectMark(p))));
  if (!projects.length) {
    $('#projects').append(h('p', { class: 'nav-empty' }, can('projects.manage') ? 'Aún no hay proyectos.' : 'Aún no participas en ninguno.'));
  }
  $('#new-project').hidden = !can('projects.manage');
  $('#backup').hidden = !can('backup');
  revealCurrentLink(view.key);
}

let revealedKey = '';
/** En móvil las vistas se deslizan en horizontal: al cambiar de vista, su enlace tiene que quedar a la vista. */
function revealCurrentLink(key) {
  if (key === revealedKey) return;
  revealedKey = key;
  const link = $('.nav [aria-current]');
  if (!link) return;
  const [box, area] = [link, link.parentElement].map(el => el.getBoundingClientRect());
  if (box.left < area.left) link.parentElement.scrollLeft -= area.left - box.left;
  if (box.right > area.right) link.parentElement.scrollLeft += box.right - area.right;
}

// Si ya estabas en esa vista la URL no cambia, así que hay que salir de la búsqueda a mano.
function leaveSearch(event) {
  const newTab = event.ctrlKey || event.metaKey || event.shiftKey;
  if (!query || newTab) return;
  clearSearch();
  if (event.currentTarget.hash === location.hash) render();
}
