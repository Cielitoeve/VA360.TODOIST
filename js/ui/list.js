'use strict';

/* ---------- Búsqueda ---------- */

let query = '';
const search = $('#search');

function clearSearch() {
  search.value = query = '';
}
search.addEventListener('input', () => {
  query = search.value.trim();
  render();
});

function matchesQuery(task) {
  const assignee = byId('users', task.assigneeId)?.name || '';
  return fold(`${task.title} ${task.notes} ${projectOf(task)?.name || ''} ${assignee}`).includes(fold(query));
}

/* ---------- Pantalla de lista ---------- */

const groupSelect = $('#group');
groupSelect.addEventListener('change', () => setGroupBy(groupSelect.value));

function renderListPage(view) {
  $('#title').replaceChildren(...[!query && view.project && projectMark(view.project), query ? 'Resultados' : view.name].filter(Boolean));
  $('#edit-project').hidden = !view.project || !!query || !can('projects.manage');
  $('#heading-extra').replaceChildren(...(query ? [] : renderExtensions('headingExtras', view)));
  groupSelect.replaceChildren(...extensions.groupings.map(g => h('option', { value: g.key }, g.name)));
  groupSelect.value = currentGrouping().key;
  groupSelect.hidden = !query && view.key === 'completadas';
  $('#quick-add').hidden = !can('task.create', view.project?.id || '');
  renderList(view);
}

function renderList(view) {
  const list = $('#list');
  const tasks = visibleTasks();
  let open, done;

  if (query) {
    const matches = tasks.filter(matchesQuery);
    open = matches.filter(t => !t.doneAt);
    done = matches.filter(t => t.doneAt);
  } else if (view.key === 'completadas') {
    const completed = tasks.filter(view.test).sort(byCompletion);
    list.replaceChildren(completed.length ? h('section', { class: 'group' }, taskList(completed)) : empty(view));
    return;
  } else {
    open = tasks.filter(view.test);
    done = view.project ? tasks.filter(t => t.doneAt && t.projectId === view.project.id) : [];
  }

  // Dentro de un proyecto no tiene sentido agrupar por proyecto.
  const grouping = view.project && !query && currentGrouping().key === 'project'
    ? extensions.groupings.find(g => g.key === 'date') : currentGrouping();
  const sections = groupTasks(open.sort(byUrgency), grouping).map(g =>
    h('section', { class: 'group' },
      h('h2', { class: `group-head${g.late ? ' late' : ''}` },
        g.project ? projectMark(g.project) : g.color && h('span', { class: 'dot', style: `--c:${g.color}` }),
        g.name, h('span', { class: 'count' }, g.tasks.length)),
      taskList(g.tasks)));

  if (!open.length && !(query && done.length)) sections.push(empty(view));
  if (done.length) {
    const wasOpen = $('#list details')?.open;
    sections.push(h('details', { class: 'group', open: !!query || wasOpen },
      h('summary', { class: 'group-head', 'data-focus': 'done-group' }, 'Completadas ', h('span', { class: 'count' }, done.length)),
      taskList(done.sort(byCompletion))));
  }
  list.replaceChildren(...sections);
}

const taskList = tasks => h('ul', { class: 'tasks' }, ...tasks.map(taskRow));

function taskRow(task) {
  const project = projectOf(task);
  return h('li', { class: `task${task.doneAt ? ' done' : ''}`, 'data-task': task.id, style: `--c:${project?.color || NO_PROJECT_COLOR}` },
    h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: !!task.doneAt, disabled: !can('task.edit', task), 'data-focus': `check-${task.id}`,
        'aria-label': `Completar: ${task.title}`, onchange: () => attempt(() => toggleTask(task.id)),
      })),
    h('button', { class: 'task-body', type: 'button', 'data-focus': `task-${task.id}`, onclick: () => openTask(task.id) },
      h('span', { class: 'task-title' }, task.title),
      task.notes && h('span', { class: 'task-notes' }, task.notes),
      h('span', { class: 'meta' },
        task.due && h('span', { class: dueClass(task) }, formatDate(task.due)),
        project && h('span', { class: 'proj' }, projectMark(project), project.name),
        task.priority > 0 && h('span', { class: `p${task.priority}` }, PRIORITIES[task.priority]),
        ...renderExtensions('rowMeta', task))),
    ...renderExtensions('rowActions', task));
}

function empty(view) {
  const [title, text] = query ? ['Sin resultados', 'Prueba con otra palabra.']
    : view.key === 'hoy' ? ['Nada para hoy', 'Aquí aparecen las tareas que vencen hoy y las atrasadas.']
    : view.key === 'completadas' ? ['Aún no hay tareas completadas', 'Al marcar una tarea, la encontrarás aquí.']
    : ['No hay tareas pendientes', can('task.create', view.project?.id || '') ? 'Escribe una arriba y pulsa Intro.' : 'Cuando haya alguna, la verás aquí.'];
  return h('div', { class: 'empty' }, h('strong', {}, title), text);
}
