'use strict';

/*
 * Los scripts son clásicos (no módulos) para que la app funcione desde file://.
 * Comparten ámbito global y el orden de carga lo marca index.html.
 */

// Con ?datos=prueba la app usa otro almacenamiento: los tests nunca tocan los datos reales.
const STORAGE_PREFIX = new URLSearchParams(location.search).get('datos') === 'prueba' ? 'todo-app-prueba' : 'todo-app';

// Los tests miran aquí si algún script falló al cargarse, antes de que puedan escuchar ellos.
if (STORAGE_PREFIX !== 'todo-app') {
  window.loadErrors = [];
  addEventListener('error', event => window.loadErrors.push(event.message));
}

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
const ROLES = {
  admin: { name: 'Administrador', description: 'Gestiona el equipo y ve todos los proyectos.' },
  member: { name: 'Miembro', description: 'Crea y edita tareas en sus proyectos.' },
  guest: { name: 'Invitado', description: 'Ve sus proyectos y comenta, sin editar.' },
};
const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024;
