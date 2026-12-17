# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

App de tareas en equipo (proyectos, usuarios con roles, subtareas, comentarios y adjuntos) hecha como clase de un curso de Claude Code. Interfaz, comentarios y documentación en español; identificadores del código en inglés.

## Ejecución

No hay build, linter ni dependencias. Se abre `index.html` directamente en el navegador.

Debe seguir funcionando desde `file://` con doble clic: por eso los archivos de `js/` son scripts clásicos con `defer` y no módulos ES (los navegadores bloquean `import` en `file://`), y no se cargan recursos externos. Comparten ámbito global y los carga `index.html` en orden; un archivo nuevo hay que añadirlo ahí. Lo de `js/features/` va dentro de un bloque `{ }` para no compartir nombres.

## Tests

```
powershell -ExecutionPolicy Bypass -File scripts/test.ps1                  # todos
powershell -ExecutionPolicy Bypass -File scripts/test.ps1 -Filter texto    # los que contengan ese texto en el nombre
powershell -ExecutionPolicy Bypass -File scripts/test.ps1 -Screenshot C:/ruta/a.png -Setup C:/ruta/preparar.js -Width 390 -Dark
```

Usan Chrome o Edge sin ventana. `tests/runner.js` tiene el ejecutor, los datos de ejemplo (`fixture()`) y `openApp()`, que abre la app real en un iframe. Los datos de prueba van aparte de los reales (`index.html?datos=prueba`). Un archivo de test nuevo hay que enlazarlo en `tests/index.html`.

## Arquitectura

Flujo en una sola dirección: evento → acción (`js/domain/actions.js`) → `commit()` → `repository` → `render()`.

- **Capas:** `js/core` (constantes, utilidades, puntos de extensión), `js/data` (esquema y almacenamiento), `js/domain` (estado, permisos y acciones), `js/ui` (interfaz común) y `js/features` (una funcionalidad por archivo, con su CSS y su test). Para pasar a una base de datos se sustituyen `repository.js` y `file-store.js`, y las acciones llaman al servidor.
- **Estado:** `state` son colecciones planas relacionadas por id (`users`, `projects`, `tasks`, `subtasks`, `comments`, `attachments`), guardadas como JSON en la clave `todo-app`. La interfaz nunca lo modifica: llama a una acción con `attempt(() => accion(...))`, que muestra como aviso los `ActionError`. `commit(change, undoMessage)` ofrece «Deshacer» restaurando una copia completa; cada `commit` descarta el deshacer previo, porque restaurarlo revertiría también el cambio nuevo.
- **Sesión:** quién usa la app y cómo agrupa están en `session` (clave `todo-app-session`), no en `state`. Cada pestaña conserva su usuario.
- **Avisos:** `toast()` para errores y `notify()` para confirmar que algo ha ido bien, que se calla si falló el guardado.
- **Esquema:** `normalize()` valida tanto lo guardado como las copias importadas, y descarta los campos que no conoce. Un campo nuevo hay que añadirlo ahí o se perderá al recargar. Si cambia la forma de los datos, se sube `SCHEMA_VERSION` y se añade su migración.
- **Permisos:** todos en `RULES` (`permissions.js`), consultados con `can(acción, recurso)`. Las acciones los exigen y la interfaz los usa para mostrar u ocultar. Para listar hay que partir de `visibleTasks()` y `visibleProjects()`, no de `state`. No son seguridad: todo está en el navegador.
- **Adjuntos:** los datos van en `state.attachments` y el contenido en IndexedDB (`fileStore`), con el mismo id.
- **Puntos de extensión:** las funcionalidades se enganchan con `extend(punto, {...})`. La lista y el contrato de cada uno están en `js/core/extensions.js`.
- **Vista actual:** vive en `location.hash` (`#hoy`, `#p-<id>`, `#t-<id>` para una tarea…), no en `state`. `currentView()` la resuelve. La búsqueda (`query`) tiene prioridad sobre la vista de lista y recorre todas las tareas visibles.
- **Pintado:** `render()` reconstruye casi todo. Lo enfocable que se regenera necesita un `data-focus` único para no perder el foco, y los campos de texto un `data-draft` para no perder lo escrito. Al salir de la tarea o cambiar de usuario, `hasUnsavedWork()` decide si hay que preguntar y `discardUnsavedWork()` lo descarta. El formulario rápido, el de la tarea y el diálogo de proyecto son HTML estático: tras cambiar proyectos o vista hay que llamar a `resetQuickAdd()`.
- **DOM:** los elementos se crean con `h()` (o `svg()`), que inserta el texto como texto. No usar `innerHTML`.
- **Fechas:** `due` es una cadena `AAAA-MM-DD` en hora local y se compara como texto. Usar `today(offset)` y `toISO()`; `Date.toISOString()` daría el día en UTC. `doneAt` es un timestamp, y `0` significa pendiente.
- **Colores:** `COLORS` es la lista cerrada de colores de proyectos y usuarios; llegan al CSS mediante la variable `--c`. El tema claro y oscuro se define con variables en `:root` de `css/base.css` y sigue la preferencia del sistema.
