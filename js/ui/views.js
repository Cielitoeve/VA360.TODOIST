'use strict';

/* Qué se está viendo. Vive en la URL, para que funcione "atrás". */

extend('views', { key: 'hoy', order: 10, name: 'Hoy', test: t => !t.doneAt && t.due && t.due <= today(), defaults: () => ({ due: today() }) });
extend('views', { key: 'proximas', order: 20, name: 'Próximas', test: t => !t.doneAt && t.due > today() });
extend('views', { key: 'todas', order: 30, name: 'Todas', test: t => !t.doneAt });
extend('views', { key: 'completadas', order: 90, name: 'Completadas', test: t => !!t.doneAt, count: false });

/** Última lista abierta: a ella se vuelve desde una tarea. */
let lastListKey = 'hoy';

/** Devuelve { type: 'list' | 'task' | 'page', key, name… }. Lo que no existe o no se puede ver lleva a «Hoy». */
function currentView() {
  const key = location.hash.slice(1);
  if (key.startsWith('t-')) {
    const task = byId('tasks', key.slice(2));
    // Sin permiso se responde igual que si no existiera.
    const visible = task && can('task.view', task) ? task : null;
    return { type: 'task', key, task: visible, name: visible?.title || 'Tarea no encontrada' };
  }
  const page = extensions.pages.find(p => p.key === key);
  if (page && isVisible(page)) return { ...page, type: 'page' };
  const project = key.startsWith('p-') && visibleProjects().find(p => p.id === key.slice(2));
  if (project) {
    return {
      type: 'list', key, name: project.name, project,
      test: t => !t.doneAt && t.projectId === project.id,
      defaults: () => ({ projectId: project.id }),
    };
  }
  return { type: 'list', ...(extensions.views.find(v => v.key === key && isVisible(v)) || extensions.views.find(v => v.key === 'hoy')) };
}

/** Vale para vistas y pantallas. */
const isVisible = item => !item.visible || item.visible();

/* ---------- Agrupación ---------- */

extend('groupings', {
  key: 'date', order: 10, name: 'Por fecha',
  groupOf(task) {
    if (!task.due) return { order: 5, name: 'Sin fecha' };
    if (task.due < today()) return { order: 0, name: 'Atrasadas', late: true };
    if (task.due === today()) return { order: 1, name: 'Hoy' };
    if (task.due === today(1)) return { order: 2, name: 'Mañana' };
    if (task.due <= today(7)) return { order: 3, name: 'Próximos 7 días' };
    return { order: 4, name: 'Más adelante' };
  },
});
extend('groupings', {
  key: 'project', order: 20, name: 'Por proyecto',
  groupOf(task) {
    const project = projectOf(task);
    return project ? { order: state.projects.indexOf(project), name: project.name, project }
                   : { order: Infinity, name: 'Sin proyecto', color: NO_PROJECT_COLOR };
  },
});
extend('groupings', {
  key: 'priority', order: 30, name: 'Por prioridad',
  groupOf: task => ({ order: -task.priority, name: PRIORITIES[task.priority] }),
});

const currentGrouping = () =>
  extensions.groupings.find(g => g.key === session.groupBy) || extensions.groupings.find(g => g.key === 'date');

function groupTasks(tasks, grouping) {
  const groups = new Map();
  for (const task of tasks) {
    const group = grouping.groupOf(task);
    if (!groups.has(group.order)) groups.set(group.order, { ...group, tasks: [] });
    groups.get(group.order).tasks.push(task);
  }
  return [...groups.values()].sort((a, b) => (a.order < b.order ? -1 : 1));
}

const byUrgency = (a, b) =>
  (a.due || '9999').localeCompare(b.due || '9999') || b.priority - a.priority || a.createdAt - b.createdAt;
const byCompletion = (a, b) => b.doneAt - a.doneAt;
