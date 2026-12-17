'use strict';

/*
 * Reglas de acceso, en un solo sitio. La interfaz las consulta para mostrar u ocultar y las
 * acciones las exigen. En el navegador solo organizan: cuando haya servidor, tendrá que repetirlas.
 */
const RULES = {
  'users.manage': isAdmin,
  'projects.manage': isAdmin,
  'backup': isAdmin,
  'project.view': (user, project) => isAdmin(user) || project.memberIds.includes(user.id),
  /** Recibe el projectId de destino; '' es sin proyecto. */
  'task.create': (user, projectId) => user.role !== 'guest' && canUseProject(user, projectId),
  'task.view': (user, task) => isAdmin(user) || (task.projectId
    ? canUseProject(user, task.projectId)
    : task.createdBy === user.id || task.assigneeId === user.id),
  /** Incluye asignar, subtareas y adjuntos. */
  'task.edit': (user, task) => user.role !== 'guest' && RULES['task.view'](user, task),
  'comment.create': (user, task) => RULES['task.view'](user, task),
  'comment.edit': (user, comment) => comment.authorId === user.id && canSeeTaskOf(user, comment),
  'comment.delete': (user, comment) => isAdmin(user) || RULES['comment.edit'](user, comment),
};

function isAdmin(user) { return user.role === 'admin'; }
function canUseProject(user, projectId) {
  if (!projectId) return true;
  const project = byId('projects', projectId);
  return !!project && RULES['project.view'](user, project);
}
function canSeeTaskOf(user, row) {
  const task = byId('tasks', row.taskId);
  return !!task && RULES['task.view'](user, task);
}

/** can('task.edit', task): si el usuario actual (u otro) puede hacer algo. */
function can(action, resource, user = currentUser()) {
  if (!RULES[action]) throw new Error(`Permiso desconocido: ${action}`);
  return !!user?.active && RULES[action](user, resource);
}

const visibleProjects = () => state.projects.filter(p => can('project.view', p));
const visibleTasks = () => state.tasks.filter(t => can('task.view', t));

/** A quién se le puede asignar una tarea de ese proyecto ('' = sin proyecto). */
const assignableUsers = projectId => state.users.filter(u => can('task.create', projectId, u));
