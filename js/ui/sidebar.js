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
    ...extensions.views.map(v => link(v.key, v.name, v.count === false ? 0 : tasks.filter(v.test).length)),
    ...extensions.pages.filter(isPageVisible).map(p => link(p.key, p.name, 0)));
  $('#projects').replaceChildren(...visibleProjects().map(p =>
    link(`p-${p.id}`, p.name, tasks.filter(t => !t.doneAt && t.projectId === p.id).length, projectMark(p))));
  $('#new-project').hidden = !can('projects.manage');
  $('#backup').hidden = !can('backup');
}

// Si ya estabas en esa vista la URL no cambia, así que hay que salir de la búsqueda a mano.
function leaveSearch(event) {
  if (!query) return;
  clearSearch();
  if (event.currentTarget.hash === location.hash) render();
}
