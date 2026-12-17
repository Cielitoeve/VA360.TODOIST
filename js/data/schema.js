'use strict';

/*
 * Forma de los datos. Son colecciones planas relacionadas por id, como las tablas de una
 * base de datos: los nombres y las relaciones de aquí sirven de punto de partida para ella.
 */
const SCHEMA_VERSION = 2;

/** Los datos vienen de una versión más nueva de la app: no hay que tocarlos. */
class NewerVersionError extends Error {}

const newAdmin = () => ({
  id: newId(), name: 'Administrador', color: '#0e8c8c', role: 'admin', active: true, createdAt: Date.now(),
});

function initialData() {
  const admin = newAdmin();
  const project = (name, color) => ({ id: newId(), name, color, icon: '', memberIds: [admin.id] });
  return {
    version: SCHEMA_VERSION,
    users: [admin],
    projects: [project('Personal', '#0e8c8c'), project('Trabajo', '#2f74d0')],
    tasks: [], subtasks: [], comments: [], attachments: [],
  };
}

/** Versión 1: un solo usuario, sin equipo. Todo lo que había pasa a ser del administrador. */
function migrateFromV1(data) {
  const admin = newAdmin();
  return {
    ...data,
    version: 2,
    users: [admin],
    projects: data.projects.map(p => p && { ...p, memberIds: [admin.id] }),
    tasks: data.tasks.map(t => t && { ...t, createdBy: admin.id }),
  };
}

/** Valida datos externos (almacenamiento o copia importada). Lanza un error si no son de esta app. */
function normalize(data) {
  if (!data || !Array.isArray(data.projects) || !Array.isArray(data.tasks)) throw new Error('Formato no válido');
  if (data.version > SCHEMA_VERSION) throw new NewerVersionError('Los datos son de una versión más nueva de la aplicación.');
  if (!data.version || data.version < 2) data = migrateFromV1(data);

  /** Filas con id y con el campo obligatorio relleno, sin ids repetidos. */
  const rows = (list, required, map) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).filter(row => {
      if (!row || !row.id || !row[required] || seen.has(String(row.id))) return false;
      seen.add(String(row.id));
      return true;
    }).map(row => ({ id: String(row.id), ...map(row) }));
  };
  const idsOf = list => new Set(list.map(row => row.id));
  const ref = (ids, id) => (ids.has(String(id)) ? String(id) : '');
  const color = value => (Object.hasOwn(COLORS, value) ? value : Object.keys(COLORS)[0]);
  const due = value => (isDate(value) ? value : '');
  /** Timestamp válido, o 0. Uno fuera de rango haría fallar a Date al mostrarlo. */
  const time = value => (Math.abs(Number(value)) <= 8.64e15 ? Number(value) : 0);
  const createdAt = row => time(row.createdAt) || Date.now();

  const users = rows(data.users, 'name', u => ({
    name: String(u.name),
    color: color(u.color),
    role: Object.hasOwn(ROLES, u.role) ? u.role : 'guest', // ante la duda, el mínimo acceso
    active: u.active !== false,
    createdAt: createdAt(u),
  }));
  if (!users.some(u => u.active && u.role === 'admin')) users.push(newAdmin());
  const userIds = idsOf(users);
  const adminId = users.find(u => u.active && u.role === 'admin').id;

  const projects = rows(data.projects, 'name', p => ({
    name: String(p.name),
    color: color(p.color),
    icon: typeof p.icon === 'string' && /^[a-z0-9-]{1,40}$/.test(p.icon) ? p.icon : '',
    memberIds: [...new Set(Array.isArray(p.memberIds) ? p.memberIds.map(String) : [])].filter(id => userIds.has(id)),
  }));
  const projectIds = idsOf(projects);

  const tasks = rows(data.tasks, 'title', t => ({
    title: String(t.title),
    notes: String(t.notes || ''),
    projectId: ref(projectIds, t.projectId),
    assigneeId: ref(userIds, t.assigneeId),
    createdBy: ref(userIds, t.createdBy) || adminId,
    due: due(t.due),
    priority: Object.hasOwn(PRIORITIES, t.priority) ? Number(t.priority) : 0,
    createdAt: createdAt(t),
    doneAt: time(t.doneAt),
  }));
  const taskIds = idsOf(tasks);
  const ofKnownTask = list => (Array.isArray(list) ? list : []).filter(row => taskIds.has(String(row?.taskId)));

  return {
    version: SCHEMA_VERSION,
    users,
    projects,
    tasks,
    subtasks: rows(ofKnownTask(data.subtasks), 'title', s => ({
      taskId: String(s.taskId),
      title: String(s.title),
      due: due(s.due),
      createdAt: createdAt(s),
      doneAt: time(s.doneAt),
    })),
    comments: rows(ofKnownTask(data.comments), 'text', c => ({
      taskId: String(c.taskId),
      authorId: ref(userIds, c.authorId),
      text: String(c.text),
      createdAt: createdAt(c),
      editedAt: time(c.editedAt),
    })),
    attachments: rows(ofKnownTask(data.attachments), 'name', a => ({
      taskId: String(a.taskId),
      uploadedBy: ref(userIds, a.uploadedBy),
      name: String(a.name),
      type: String(a.type || ''),
      size: Number(a.size) || 0,
      createdAt: createdAt(a),
    })),
  };
}
