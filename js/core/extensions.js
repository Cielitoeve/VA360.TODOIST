'use strict';

/*
 * Puntos de extensión: cada archivo de js/features/ añade su parte a la interfaz sin
 * tocar el código común. Todos los elementos llevan `key` único y `order` (menor = antes).
 *
 * views            Vista de lista en la barra lateral.
 *                  { name, test(task), count?: false, visible?(): bool, defaults?(): valores iniciales del formulario rápido }
 * pages            Pantalla completa en #key, enlazada en la barra lateral.
 *                  { name, render(): Node, visible?(): bool } Con `visible` falso no aparece ni se puede abrir.
 * groupings        Opción de «Agrupar». { name, groupOf(task): { order, name, color?, project?, late? } }
 *                  `order` identifica al grupo: dos grupos distintos no pueden compartirlo.
 * taskFields       Campo en el formulario rápido y en la pantalla de tarea; `key` es el campo de la tarea.
 *                  { label, create({ form, projectId, value }): control con .value }
 *                  Se vuelve a crear al cambiar el proyecto. Si `value` no es válido, debe quedar vacío.
 * rowMeta          Detalle bajo el título en la lista. { render(task): Node|null } Sin controles: va dentro de un botón.
 * rowActions       Controles al final de la fila. { render(task): Node|null }
 * taskActions      Botones en la cabecera de la pantalla de tarea. { render(task): Node|null }
 * taskSections     Sección de la pantalla de tarea. { title, render(task): Node|null }
 * projectMarks     Cómo se pinta la marca de un proyecto; gana la última. { render(project): Node }
 * projectSections  Sección del diálogo de proyecto.
 *                  { render(project|null): Node, read(node): valores, confirm?(project, valores): bool }
 *                  `confirm` se consulta al guardar un proyecto existente; con false no se guarda.
 * headingExtras    Junto al título de la lista. { render(view): Node|null }
 * sidebarSections  Parte superior de la barra lateral. { render(): Node|null }
 * backupParts      Datos fuera de `state` que van en la copia; se guardan bajo `key`.
 *                  { async collect(state): valor JSON, async restore(valor, data) }
 *                  `restore` se llama antes de sustituir los datos; valor es undefined si la copia no lo trae.
 * startup          Trabajo al arrancar, ya pintada la app. { async run() }
 *
 * render() vuelve a crear casi todo. En lo que se regenera:
 *   data-focus="clave-única"  conserva el foco y la posición del cursor.
 *   data-draft="clave-única"  conserva lo escrito y no guardado. Hay que vaciar el campo antes de
 *                             llamar a la acción que lo guarda (y devolverle el valor si falla).
 */
const extensions = {
  views: [], pages: [], groupings: [], taskFields: [], rowMeta: [], rowActions: [], taskActions: [],
  taskSections: [], projectMarks: [], projectSections: [], headingExtras: [], sidebarSections: [],
  backupParts: [], startup: [],
};

function extend(point, item) {
  const list = extensions[point];
  if (!list) throw new Error(`Punto de extensión desconocido: ${point}`);
  if (list.some(i => i.key === item.key)) throw new Error(`Extensión repetida en ${point}: ${item.key}`);
  list.push({ order: 100, ...item });
  list.sort((a, b) => a.order - b.order);
}

/** Pinta un punto de extensión y descarta lo que no tenga nada que mostrar. */
const renderExtensions = (point, ...args) => extensions[point].map(item => item.render(...args)).filter(Boolean);
