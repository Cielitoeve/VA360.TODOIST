'use strict';

/* ---------- Constantes ---------- */

const STORAGE_KEY = 'todo-app';
const COLORS = {
  '#d6453d': 'Rojo',
  '#d9730d': 'Naranja',
  '#b88a00': 'Mostaza',
  '#3f8f3f': 'Verde',
  '#0e8c8c': 'Turquesa',
  '#2f74d0': 'Azul',
  '#8255d1': 'Violeta',
  '#c8448f': 'Rosa',
};
const NO_PROJECT_COLOR = '#7d8b88';
const PRIORITIES = { 0: 'Sin prioridad', 1: 'Prioridad baja', 2: 'Prioridad media', 3: 'Prioridad alta' };
const VIEWS = {
  hoy: { name: 'Hoy', test: t => !t.doneAt && t.due && t.due <= today() },
  proximas: { name: 'Próximas', test: t => !t.doneAt && t.due > today() },
  todas: { name: 'Todas', test: t => !t.doneAt },
  completadas: { name: 'Completadas', test: t => !!t.doneAt },
};

/* ---------- Utilidades ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Crea un elemento. El texto se inserta siempre como texto, nunca como HTML. */
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.filter(c => c != null && c !== false));
  return el;
}

// Las fechas límite son cadenas AAAA-MM-DD en hora local: se comparan y ordenan como texto.
function toISO(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function today(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toISO(d);
}
function formatDate(iso) {
  if (iso === today(-1)) return 'Ayer';
  if (iso === today()) return 'Hoy';
  if (iso === today(1)) return 'Mañana';
  const date = new Date(iso + 'T00:00');
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('es-ES', {
    weekday: 'short', day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric',
  });
}

/* ---------- Datos ---------- */

/** Valida datos externos (almacenamiento o copia importada). Lanza un error si no son de esta app. */
function normalize(data) {
  if (!data || !Array.isArray(data.projects) || !Array.isArray(data.tasks)) throw new Error('Formato no válido');
  const projects = data.projects.filter(p => p && p.id && p.name).map(p => ({
    id: String(p.id),
    name: String(p.name),
    color: p.color in COLORS ? p.color : Object.keys(COLORS)[0],
  }));
  const ids = new Set(projects.map(p => p.id));
  const tasks = data.tasks.filter(t => t && t.id && t.title).map(t => ({
    id: String(t.id),
    title: String(t.title),
    notes: String(t.notes || ''),
    projectId: ids.has(t.projectId) ? t.projectId : '',
    due: /^\d{4}-\d{2}-\d{2}$/.test(t.due) ? t.due : '',
    priority: t.priority in PRIORITIES ? Number(t.priority) : 0,
    createdAt: Number(t.createdAt) || Date.now(),
    doneAt: Number(t.doneAt) || 0,
  }));
  return { projects, tasks, groupBy: ['date', 'project', 'priority'].includes(data.groupBy) ? data.groupBy : 'date' };
}

function load() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      return normalize(JSON.parse(raw));
    } catch {
      // No perder lo que hubiera: se aparta antes de empezar de cero.
      localStorage.setItem(`${STORAGE_KEY}-dañado`, raw);
    }
  }
  return {
    projects: [
      { id: newId(), name: 'Personal', color: '#0e8c8c' },
      { id: newId(), name: 'Trabajo', color: '#2f74d0' },
    ],
    tasks: [],
    groupBy: 'date',
  };
}

let state = load();
let query = '';

/** Aplica un cambio, guarda y repinta. Con `undoMessage` ofrece deshacerlo. */
function commit(change, undoMessage) {
  const before = JSON.stringify(state);
  change(state);
  hideToast(); // un "deshacer" anterior revertiría también este cambio
  if (save() && undoMessage) {
    toast(undoMessage, () => { state = JSON.parse(before); save(); render(); resetQuickAdd(); });
  }
  render();
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    toast('No se ha podido guardar. Exporta una copia para no perder los cambios.');
    return false;
  }
}

const projectOf = task => state.projects.find(p => p.id === task.projectId);

/* ---------- Vista actual (en la URL, para que funcione "atrás") ---------- */

function currentView() {
  const key = location.hash.slice(1);
  const project = state.projects.find(p => `p-${p.id}` === key);
  if (project) return { key, name: project.name, project, test: t => !t.doneAt && t.projectId === project.id };
  return key in VIEWS ? { key, ...VIEWS[key] } : { key: 'hoy', ...VIEWS.hoy };
}

/* ---------- Agrupación ---------- */

function groupOf(task, groupBy) {
  if (groupBy === 'project') {
    const p = projectOf(task);
    return p ? { order: state.projects.indexOf(p), name: p.name, color: p.color }
             : { order: Infinity, name: 'Sin proyecto', color: NO_PROJECT_COLOR };
  }
  if (groupBy === 'priority') return { order: -task.priority, name: PRIORITIES[task.priority] };
  if (!task.due) return { order: 5, name: 'Sin fecha' };
  if (task.due < today()) return { order: 0, name: 'Atrasadas', late: true };
  if (task.due === today()) return { order: 1, name: 'Hoy' };
  if (task.due === today(1)) return { order: 2, name: 'Mañana' };
  if (task.due <= today(7)) return { order: 3, name: 'Próximos 7 días' };
  return { order: 4, name: 'Más adelante' };
}

function groupTasks(tasks, groupBy) {
  const groups = new Map();
  for (const task of tasks) {
    const group = groupOf(task, groupBy);
    if (!groups.has(group.order)) groups.set(group.order, { ...group, tasks: [] });
    groups.get(group.order).tasks.push(task);
  }
  return [...groups.values()].sort((a, b) => (a.order < b.order ? -1 : 1));
}

const byUrgency = (a, b) =>
  (a.due || '9999').localeCompare(b.due || '9999') || b.priority - a.priority || a.createdAt - b.createdAt;
const byCompletion = (a, b) => b.doneAt - a.doneAt;

/* ---------- Pintado ---------- */

function render() {
  const focusKey = document.activeElement?.dataset.focus;
  const view = currentView();

  renderSidebar(view);
  $('#title').textContent = query ? 'Resultados' : view.name;
  document.title = `${view.name} · Tareas`;
  $('#edit-project').hidden = !view.project || !!query;
  $('#group').value = state.groupBy;
  $('#group').hidden = !query && view.key === 'completadas';
  renderList(view);

  if (focusKey) $(`[data-focus="${CSS.escape(focusKey)}"]`)?.focus();
}

// Si ya estabas en esa vista la URL no cambia, así que hay que salir de la búsqueda a mano.
function leaveSearch(event) {
  if (!query || event.currentTarget.hash !== location.hash) return;
  clearSearch();
  render();
}

function renderSidebar(view) {
  const link = (key, name, count, color) =>
    h('a', { href: `#${key}`, onclick: leaveSearch, 'data-focus': `nav-${key}`, 'aria-current': !query && view.key === key && 'page' },
      color && h('span', { class: 'dot', style: `--c:${color}` }),
      h('span', { class: 'name', title: name }, name),
      count > 0 && h('span', { class: 'count' }, count));

  $('#views').replaceChildren(...Object.entries(VIEWS).map(([key, v]) =>
    link(key, v.name, key === 'completadas' ? 0 : state.tasks.filter(v.test).length)));
  $('#projects').replaceChildren(...state.projects.map(p =>
    link(`p-${p.id}`, p.name, state.tasks.filter(t => !t.doneAt && t.projectId === p.id).length, p.color)));
}

function renderList(view) {
  const list = $('#list');
  let open, done;

  if (query) {
    const matches = state.tasks.filter(t =>
      fold(`${t.title} ${t.notes} ${projectOf(t)?.name || ''}`).includes(fold(query)));
    open = matches.filter(t => !t.doneAt);
    done = matches.filter(t => t.doneAt);
  } else if (view.key === 'completadas') {
    const tasks = state.tasks.filter(view.test).sort(byCompletion);
    list.replaceChildren(tasks.length ? h('section', { class: 'group' }, taskList(tasks)) : empty(view));
    return;
  } else {
    open = state.tasks.filter(view.test);
    done = view.project ? state.tasks.filter(t => t.doneAt && t.projectId === view.project.id) : [];
  }

  // Dentro de un proyecto no tiene sentido agrupar por proyecto.
  const groupBy = view.project && !query && state.groupBy === 'project' ? 'date' : state.groupBy;
  const sections = groupTasks(open.sort(byUrgency), groupBy).map(g =>
    h('section', { class: 'group' },
      h('h2', { class: `group-head${g.late ? ' late' : ''}` },
        g.color && h('span', { class: 'dot', style: `--c:${g.color}` }),
        g.name, h('span', { class: 'count' }, g.tasks.length)),
      taskList(g.tasks)));

  if (!open.length && !(query && done.length)) sections.push(empty(view));
  if (done.length) {
    const wasOpen = $('#list details')?.open;
    sections.push(h('details', { class: 'group', open: !!query || wasOpen },
      h('summary', { class: 'group-head' }, 'Completadas ', h('span', { class: 'count' }, done.length)),
      taskList(done.sort(byCompletion))));
  }
  list.replaceChildren(...sections);
}

/** Minúsculas y sin acentos, para que "reunion" encuentre "Reunión". */
const fold = text => text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

const taskList = tasks => h('ul', { class: 'tasks' }, ...tasks.map(taskRow));

function taskRow(task) {
  const project = projectOf(task);
  const dueClass = task.doneAt ? '' : task.due < today() ? 'late' : task.due === today() ? 'today' : '';
  return h('li', { class: `task${task.doneAt ? ' done' : ''}`, style: `--c:${project?.color || NO_PROJECT_COLOR}` },
    h('label', { class: 'check' },
      h('input', {
        type: 'checkbox', checked: !!task.doneAt, 'data-focus': `check-${task.id}`,
        'aria-label': `Completar: ${task.title}`, onchange: () => toggleTask(task.id),
      })),
    h('button', { class: 'task-body', type: 'button', 'data-focus': `task-${task.id}`, onclick: () => openTask(task.id) },
      h('span', { class: 'task-title' }, task.title),
      task.notes && h('span', { class: 'task-notes' }, task.notes),
      h('span', { class: 'meta' },
        task.due && h('span', { class: dueClass }, formatDate(task.due)),
        project && h('span', { class: 'proj' }, h('span', { class: 'dot' }), project.name),
        task.priority > 0 && h('span', { class: `p${task.priority}` }, PRIORITIES[task.priority]))));
}

function empty(view) {
  const [title, text] = query ? ['Sin resultados', 'Prueba con otra palabra.']
    : view.key === 'hoy' ? ['Nada para hoy', 'Aquí aparecen las tareas que vencen hoy y las atrasadas.']
    : view.key === 'completadas' ? ['Aún no hay tareas completadas', 'Al marcar una tarea, la encontrarás aquí.']
    : ['No hay tareas pendientes', 'Escribe una arriba y pulsa Intro.'];
  return h('div', { class: 'empty' }, h('strong', {}, title), text);
}

/* ---------- Aviso con "Deshacer" ---------- */

let toastTimer, toastUndo;

function toast(message, undo) {
  clearTimeout(toastTimer);
  toastUndo = undo;
  $('#toast span').textContent = message;
  $('#toast button').hidden = !undo;
  $('#toast').hidden = false;
  toastTimer = setTimeout(hideToast, 7000);
}
function hideToast() {
  clearTimeout(toastTimer);
  toastUndo = null;
  $('#toast').hidden = true;
}
$('#toast button').addEventListener('click', () => {
  const undo = toastUndo;
  hideToast();
  undo?.();
});

/* ---------- Tareas ---------- */

function fillSelects(form) {
  form.projectId.replaceChildren(
    h('option', { value: '' }, 'Sin proyecto'),
    ...state.projects.map(p => h('option', { value: p.id }, p.name)));
  form.priority.replaceChildren(
    ...Object.entries(PRIORITIES).map(([value, name]) => h('option', { value }, name)));
}

const readTask = form => ({
  title: form.elements.title.value.trim(),
  projectId: form.projectId.value,
  due: form.due.value,
  priority: Number(form.priority.value),
});

function toggleTask(id) {
  const done = !state.tasks.find(t => t.id === id).doneAt;
  commit(s => { s.tasks.find(t => t.id === id).doneAt = done ? Date.now() : 0; },
    done ? 'Tarea completada' : 'Tarea reabierta');
}

const quickAdd = $('#quick-add');

/** El formulario rápido hereda el contexto: el proyecto abierto, o la fecha de hoy en "Hoy". */
function resetQuickAdd() {
  const view = currentView();
  fillSelects(quickAdd);
  quickAdd.projectId.value = view.project?.id || '';
  quickAdd.due.value = view.key === 'hoy' ? today() : '';
  quickAdd.priority.value = '0';
}

quickAdd.addEventListener('submit', event => {
  event.preventDefault();
  const values = readTask(quickAdd);
  if (!values.title) return;
  const task = { id: newId(), notes: '', createdAt: Date.now(), doneAt: 0, ...values };
  clearSearch();
  commit(s => s.tasks.push(task));
  if (!currentView().test(task)) {
    toast(`Añadida en ${projectOf(task)?.name || (task.due > today() ? 'Próximas' : task.due ? 'Hoy' : 'Todas')}`);
  }
  quickAdd.elements.title.value = '';
  resetQuickAdd();
  quickAdd.elements.title.focus();
});

/* ---------- Diálogos ---------- */

const taskDialog = $('#task-dialog');
const projectDialog = $('#project-dialog');
let editingId = null;

function openTask(id) {
  const task = state.tasks.find(t => t.id === id);
  const form = $('form', taskDialog);
  editingId = id;
  fillSelects(form);
  form.elements.title.value = task.title;
  form.notes.value = task.notes;
  form.projectId.value = task.projectId;
  form.due.value = task.due;
  form.priority.value = task.priority;
  taskDialog.showModal();
}

$('form', taskDialog).addEventListener('submit', event => {
  event.preventDefault();
  const form = event.target;
  const values = { ...readTask(form), notes: form.notes.value.trim() };
  if (!values.title) return;
  taskDialog.close();
  commit(s => Object.assign(s.tasks.find(t => t.id === editingId) || {}, values));
});

$('[data-delete]', taskDialog).addEventListener('click', () => {
  taskDialog.close();
  commit(s => { s.tasks = s.tasks.filter(t => t.id !== editingId); }, 'Tarea eliminada');
});

$('#swatches').append(...Object.entries(COLORS).map(([value, name]) =>
  h('input', { type: 'radio', name: 'color', value, style: `--c:${value}`, 'aria-label': name, title: name })));

function openProject(project) {
  const form = $('form', projectDialog);
  const used = state.projects.map(p => p.color);
  editingId = project?.id || null;
  $('#project-dialog-title').textContent = project ? 'Editar proyecto' : 'Nuevo proyecto';
  $('[data-delete]', projectDialog).hidden = !project;
  form.elements.name.value = project?.name || '';
  form.elements.color.value = project?.color
    || Object.keys(COLORS).find(c => !used.includes(c)) || Object.keys(COLORS)[0];
  projectDialog.showModal();
}

$('form', projectDialog).addEventListener('submit', event => {
  event.preventDefault();
  const { name, color } = event.target.elements;
  const values = { name: name.value.trim(), color: color.value };
  if (!values.name) return;
  const id = editingId || newId();
  const isNew = !editingId;
  projectDialog.close();
  commit(s => {
    if (isNew) s.projects.push({ id, ...values });
    else Object.assign(s.projects.find(p => p.id === id) || {}, values);
  });
  if (isNew) location.hash = `p-${id}`;
  else resetQuickAdd();
});

$('[data-delete]', projectDialog).addEventListener('click', () => {
  projectDialog.close();
  commit(s => {
    s.projects = s.projects.filter(p => p.id !== editingId);
    for (const t of s.tasks) if (t.projectId === editingId) t.projectId = '';
  }, 'Proyecto eliminado. Sus tareas siguen en «Todas».');
  resetQuickAdd();
});

for (const dialog of [taskDialog, projectDialog]) {
  $('[data-close]', dialog).addEventListener('click', () => dialog.close());
}
$('#new-project').addEventListener('click', () => openProject());
$('#edit-project').addEventListener('click', () => openProject(currentView().project));

/* ---------- Búsqueda y agrupación ---------- */

const search = $('#search');
function clearSearch() {
  search.value = query = '';
}
search.addEventListener('input', () => {
  query = search.value.trim();
  render();
});
$('#group').addEventListener('change', event => commit(s => { s.groupBy = event.target.value; }));

/* ---------- Copia de seguridad ---------- */

$('#export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  h('a', { href: url, download: `tareas-${today()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('#import').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  let data;
  try {
    data = normalize(JSON.parse(await file.text()));
  } catch {
    toast('Ese archivo no es una copia de esta aplicación.');
    return;
  }
  if (!confirm(`La copia tiene ${data.tasks.length} tareas y sustituirá a las actuales. ¿Continuar?`)) return;
  commit(() => { state = data; }, 'Copia importada');
  resetQuickAdd();
});

/* ---------- Eventos globales ---------- */

addEventListener('hashchange', () => {
  clearSearch();
  render();
  resetQuickAdd();
});

// Cambios hechos en otra pestaña.
addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return;
  state = load();
  hideToast();
  render();
  resetQuickAdd();
});

// Al volver a la pestaña puede haber cambiado el día.
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

document.addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || $('dialog[open]')) return;
  if (event.target.matches('input:not([type=checkbox]), select, textarea')) return;
  if (event.key === 'n' || event.key === 'N') { event.preventDefault(); quickAdd.elements.title.focus(); }
  if (event.key === '/') { event.preventDefault(); search.focus(); }
});

render();
resetQuickAdd();
