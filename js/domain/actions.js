'use strict';

/*
 * Todo lo que se puede hacer en la app. Cada acción comprueba permisos y reglas, y lanza
 * ActionError con un mensaje para el usuario si no se puede. Son asíncronas para poder
 * pasar a ser llamadas al servidor.
 *
 * Desde la interfaz: attempt(() => toggleTask(id)), que muestra el error como aviso.
 */
class ActionError extends Error {}

/** Ejecuta una acción. Devuelve true si ha ido bien; si se ha rechazado, avisa y devuelve false. */
async function attempt(action) {
  try {
    await action();
    return true;
  } catch (error) {
    if (!(error instanceof ActionError)) throw error;
    toast(error.message);
    return false;
  }
}

function demand(condition, message) {
  if (!condition) throw new ActionError(message);
}
const allow = (action, resource) => demand(can(action, resource), 'No tienes permiso para hacer esto.');
function existing(collection, id, message = 'Ese elemento ya no existe.') {
  const row = byId(collection, id);
  demand(row, message);
  return row;
}
/** Copia solo los campos permitidos, para que nadie cambie ids o autoría por esta vía. */
function pick(values, fields) {
  return Object.fromEntries(fields.filter(f => values[f] !== undefined).map(f => [f, values[f]]));
}
function requiredText(value, message) {
  const text = String(value ?? '').trim();
  demand(text, message);
  return text;
}
const demandDue = due => demand(!due || isDate(due), 'La fecha límite no es válida.');

/* ---------- Sesión ---------- */

async function setCurrentUser(id) {
  const user = existing('users', id);
  demand(user.active, 'Ese usuario está desactivado.');
  session.userId = id;
  sessionStore.save({ userId: id });
  hideToast(); // el "deshacer" pendiente era de otra persona
  render();
  resetQuickAdd();
}

async function setGroupBy(groupBy) {
  session.groupBy = groupBy;
  sessionStore.save({ groupBy });
  render();
}

/* ---------- Usuarios ---------- */

const USER_FIELDS = ['name', 'color', 'role', 'active'];

function checkUser(values) {
  if (values.name !== undefined) values.name = requiredText(values.name, 'Escribe un nombre.');
  demand(values.role === undefined || Object.hasOwn(ROLES, values.role), 'Ese rol no existe.');
  demand(values.color === undefined || Object.hasOwn(COLORS, values.color), 'Ese color no existe.');
  return values;
}

async function createUser(values) {
  allow('users.manage');
  const user = {
    id: newId(), color: Object.keys(COLORS)[0], role: 'member', active: true, createdAt: Date.now(),
    ...checkUser({ name: '', ...pick(values, USER_FIELDS) }),
  };
  await commit(s => { s.users.push(user); });
  return user.id;
}

/** También activa y desactiva. Los usuarios no se borran, para conservar la autoría. */
async function updateUser(id, values) {
  allow('users.manage');
  const changes = checkUser(pick(values, USER_FIELDS));
  const next = { ...existing('users', id), ...changes };
  demand(next.active || id !== currentUser().id, 'No puedes desactivarte a ti mismo.');
  demand(state.users.map(u => (u.id === id ? next : u)).some(u => u.active && u.role === 'admin'),
    'Tiene que quedar al menos un administrador activo.');
  await commitAccess(s => { Object.assign(s.users.find(u => u.id === id), changes); });
}

/** Aplica un cambio de acceso y deja sin asignar las tareas pendientes de quien lo pierde. */
async function commitAccess(change) {
  let released = 0;
  await commit(s => {
    change(s);
    for (const task of s.tasks) {
      if (task.doneAt || !task.assigneeId || canBeAssigned(task.assigneeId, task.projectId)) continue;
      task.assigneeId = '';
      released++;
    }
  });
  if (released) notify(released === 1 ? 'Una tarea ha quedado sin asignar.' : `${released} tareas han quedado sin asignar.`);
}

/* ---------- Proyectos ---------- */

const PROJECT_FIELDS = ['name', 'color', 'icon', 'memberIds'];

function checkProject(values) {
  if (values.name !== undefined) values.name = requiredText(values.name, 'Escribe un nombre para el proyecto.');
  demand(values.color === undefined || Object.hasOwn(COLORS, values.color), 'Ese color no existe.');
  if (values.memberIds) values.memberIds = [...new Set(values.memberIds)].filter(id => byId('users', id));
  return values;
}

async function createProject(values) {
  allow('projects.manage');
  const project = {
    id: newId(), color: Object.keys(COLORS)[0], icon: '', memberIds: [currentUser().id],
    ...checkProject({ name: '', ...pick(values, PROJECT_FIELDS) }),
  };
  await commit(s => { s.projects.push(project); });
  return project.id;
}

async function updateProject(id, values) {
  allow('projects.manage');
  existing('projects', id, 'Ese proyecto ya no existe.');
  const changes = checkProject(pick(values, PROJECT_FIELDS));
  await commitAccess(s => { Object.assign(s.projects.find(p => p.id === id), changes); });
}

async function deleteProject(id) {
  allow('projects.manage');
  existing('projects', id, 'Ese proyecto ya no existe.');
  await commit(s => {
    s.projects = s.projects.filter(p => p.id !== id);
    for (const t of s.tasks) if (t.projectId === id) t.projectId = '';
  }, 'Proyecto eliminado. Sus tareas quedan sin proyecto: las ven quien las creó, su responsable y los administradores.');
}

/* ---------- Tareas ---------- */

const TASK_FIELDS = ['title', 'notes', 'projectId', 'assigneeId', 'due', 'priority'];
const canBeAssigned = (userId, projectId) => assignableUsers(projectId).some(u => u.id === userId);
const demandAssignable = (userId, projectId) =>
  demand(!userId || canBeAssigned(userId, projectId), 'Esa persona no puede tener tareas en este proyecto.');

function checkTask(values) {
  if (values.title !== undefined) values.title = requiredText(values.title, 'Escribe un título para la tarea.');
  if (values.notes !== undefined) values.notes = String(values.notes).trim();
  if (values.priority !== undefined) {
    demand(Object.hasOwn(PRIORITIES, values.priority), 'Esa prioridad no existe.');
    values.priority = Number(values.priority);
  }
  demandDue(values.due);
  return values;
}

async function createTask(values) {
  const task = {
    id: newId(), notes: '', projectId: '', assigneeId: '', createdBy: currentUser().id,
    due: '', priority: 0, createdAt: Date.now(), doneAt: 0,
    ...checkTask({ title: '', ...pick(values, TASK_FIELDS) }),
  };
  allow('task.create', task.projectId);
  demandAssignable(task.assigneeId, task.projectId);
  await commit(s => { s.tasks.push(task); });
  return task.id;
}

async function updateTask(id, values) {
  const task = existing('tasks', id, 'Esa tarea ya no existe.');
  allow('task.edit', task);
  const changes = checkTask(pick(values, TASK_FIELDS));
  const next = { ...task, ...changes };
  if (next.projectId !== task.projectId) {
    allow('task.create', next.projectId);
    demand(can('task.view', next), 'Sin proyecto dejarías de ver esta tarea: ni la has creado ni la tienes asignada.');
    // Al cambiar de proyecto, quien no tenga acceso al nuevo deja de ser responsable.
    if (changes.assigneeId === undefined && !canBeAssigned(task.assigneeId, next.projectId)) changes.assigneeId = '';
  }
  if (changes.assigneeId && (changes.assigneeId !== task.assigneeId || next.projectId !== task.projectId)) {
    demandAssignable(changes.assigneeId, next.projectId);
  }
  await commit(s => { Object.assign(s.tasks.find(t => t.id === id), changes); });
}

/** Asigna la tarea a alguien; con '' la deja sin asignar. */
const assignTask = (id, userId) => updateTask(id, { assigneeId: userId });

async function toggleTask(id) {
  const task = existing('tasks', id, 'Esa tarea ya no existe.');
  allow('task.edit', task);
  const done = !task.doneAt;
  await commit(s => {
    const target = s.tasks.find(t => t.id === id);
    target.doneAt = done ? Date.now() : 0;
    // El responsable puede haber perdido el acceso mientras estaba completada.
    if (!done && !canBeAssigned(target.assigneeId, target.projectId)) target.assigneeId = '';
  }, done ? 'Tarea completada' : 'Tarea reabierta');
}

async function deleteTask(id) {
  allow('task.edit', existing('tasks', id, 'Esa tarea ya no existe.'));
  await commit(s => {
    s.tasks = s.tasks.filter(t => t.id !== id);
    for (const key of ['subtasks', 'comments', 'attachments']) s[key] = s[key].filter(row => row.taskId !== id);
  }, 'Tarea eliminada');
}

/* ---------- Subtareas ---------- */

function editableSubtask(id) {
  const subtask = existing('subtasks', id, 'Esa subtarea ya no existe.');
  allow('task.edit', existing('tasks', subtask.taskId));
  return subtask;
}
function checkSubtask(values) {
  if (values.title !== undefined) values.title = requiredText(values.title, 'Escribe la subtarea.');
  demandDue(values.due);
  return values;
}

async function addSubtask(taskId, values) {
  allow('task.edit', existing('tasks', taskId, 'Esa tarea ya no existe.'));
  const subtask = {
    id: newId(), taskId, due: '', createdAt: Date.now(), doneAt: 0,
    ...checkSubtask({ title: '', ...pick(values, ['title', 'due']) }),
  };
  await commit(s => { s.subtasks.push(subtask); });
  return subtask.id;
}

async function updateSubtask(id, values) {
  editableSubtask(id);
  const changes = checkSubtask(pick(values, ['title', 'due']));
  await commit(s => { Object.assign(s.subtasks.find(row => row.id === id), changes); });
}

async function toggleSubtask(id) {
  const done = !editableSubtask(id).doneAt;
  await commit(s => { s.subtasks.find(row => row.id === id).doneAt = done ? Date.now() : 0; });
}

async function deleteSubtask(id) {
  editableSubtask(id);
  await commit(s => { s.subtasks = s.subtasks.filter(row => row.id !== id); }, 'Subtarea eliminada');
}

/* ---------- Comentarios ---------- */

async function addComment(taskId, text) {
  allow('comment.create', existing('tasks', taskId, 'Esa tarea ya no existe.'));
  const comment = {
    id: newId(), taskId, authorId: currentUser().id, text: requiredText(text, 'Escribe un comentario.'),
    createdAt: Date.now(), editedAt: 0,
  };
  await commit(s => { s.comments.push(comment); });
  return comment.id;
}

async function updateComment(id, text) {
  allow('comment.edit', existing('comments', id, 'Ese comentario ya no existe.'));
  const changes = { text: requiredText(text, 'Escribe un comentario.'), editedAt: Date.now() };
  await commit(s => { Object.assign(s.comments.find(row => row.id === id), changes); });
}

async function deleteComment(id) {
  allow('comment.delete', existing('comments', id, 'Ese comentario ya no existe.'));
  await commit(s => { s.comments = s.comments.filter(row => row.id !== id); }, 'Comentario eliminado');
}

/* ---------- Adjuntos ---------- */

/** Guarda el contenido y después sus datos, para que nunca haya un adjunto sin archivo. */
async function addAttachment(taskId, file) {
  const user = currentUser(); // puede cambiar mientras se guarda
  const check = () => demand(can('task.edit', existing('tasks', taskId, 'Esa tarea ya no existe.'), user), 'No tienes permiso para hacer esto.');
  check();
  demand(file.size <= MAX_ATTACHMENT_SIZE, `«${file.name}» supera los 25 MB.`);
  const attachment = {
    id: newId(), taskId, uploadedBy: user.id, name: file.name || 'archivo', type: file.type || '',
    size: file.size, createdAt: Date.now(),
  };
  try {
    await fileStore.put(attachment.id, file);
  } catch {
    throw new ActionError(`No se ha podido guardar «${attachment.name}». Puede que no quede espacio.`);
  }
  check(); // la tarea puede haberse borrado mientras se guardaba
  await commit(s => { s.attachments.push(attachment); });
  return attachment.id;
}

/** El contenido se queda en fileStore para poder deshacer; se limpia al arrancar. */
async function deleteAttachment(id) {
  const attachment = existing('attachments', id, 'Ese archivo ya no existe.');
  allow('task.edit', existing('tasks', attachment.taskId));
  await commit(s => { s.attachments = s.attachments.filter(row => row.id !== id); }, 'Archivo eliminado');
}

/* ---------- Copia de seguridad ---------- */

/** Sustituye todos los datos por otros ya validados con normalize(). */
async function replaceData(data) {
  allow('backup');
  await commit(() => { state = data; }, 'Copia importada');
}
