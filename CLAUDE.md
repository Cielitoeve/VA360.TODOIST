# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

App de tareas (proyectos con color, fechas límite, prioridades) hecha como clase de un curso de Claude Code. Interfaz, comentarios y documentación en español; identificadores del código en inglés.

## Ejecución

No hay build, linter, dependencias ni tests en el repositorio. Se abre `index.html` directamente en el navegador.

Debe seguir funcionando desde `file://` con doble clic: por eso `app.js` es un script clásico con `defer` y no un módulo ES (los navegadores bloquean `import` en `file://`), y no se cargan recursos externos.

## Arquitectura

Todo el comportamiento está en `app.js`, con un flujo en una sola dirección: evento → `commit()` → `localStorage` → `render()`.

- **Estado:** un único objeto `state` (`projects`, `tasks`, `groupBy`) guardado como JSON en la clave `todo-app`. Los cambios de datos pasan por `commit(change, undoMessage)`, que guarda, repinta y, si recibe mensaje, ofrece «Deshacer» restaurando una copia completa del estado anterior. Cada `commit` descarta el deshacer previo, porque restaurarlo revertiría también el cambio nuevo.
- **Esquema:** `normalize()` valida tanto lo leído de `localStorage` como las copias importadas, y descarta los campos que no conoce. Un campo nuevo en tareas o proyectos hay que añadirlo ahí o se perderá al recargar.
- **Vista actual:** vive en `location.hash` (`#hoy`, `#todas`, `#p-<id>`…), no en `state`. `currentView()` la resuelve; cada vista define con `test` qué tareas muestra. La búsqueda (`query`) tiene prioridad sobre la vista y recorre todas las tareas.
- **Pintado:** `render()` reconstruye la barra lateral y la lista enteras. Los elementos enfocables que se regeneran necesitan un `data-focus` único para no perder el foco del teclado. El formulario rápido y los diálogos son HTML estático: tras cambiar proyectos o vista hay que llamar a `resetQuickAdd()` para actualizar sus selectores.
- **DOM:** los elementos se crean con `h()`, que inserta el texto como texto. No usar `innerHTML` con datos del usuario.
- **Fechas:** `due` es una cadena `AAAA-MM-DD` en hora local y se compara como texto. Usar `today(offset)` y `toISO()`; `Date.toISOString()` daría el día en UTC. `doneAt` es un timestamp, y `0` significa pendiente.
- **Colores:** `COLORS` es la lista cerrada de colores de proyecto; llegan al CSS mediante la variable `--c`. El tema claro y oscuro se define con variables en `:root` de `styles.css` y sigue la preferencia del sistema.
