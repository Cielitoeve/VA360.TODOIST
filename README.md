# VA360.TODOIST

Aplicación de tareas para equipos: proyectos, responsables, subtareas, comentarios y adjuntos.

> **Este repositorio es una clase de mi curso de Claude Code.** La aplicación se ha creado conversando con Claude Code, desde una carpeta vacía hasta su publicación en GitHub.

## Cómo abrirla

1. Descarga el repositorio: botón **Code → Download ZIP**, y descomprímelo.
2. Haz doble clic en `index.html` desde el explorador de archivos.

No hay que instalar nada.

## Qué hace

- Proyectos con color e icono, y control de quién puede ver cada uno.
- Pantalla propia para cada tarea, con notas, subtareas, comentarios y archivos adjuntos (hasta 25 MB cada uno).
- Usuarios con rol de administrador, miembro o invitado.
- Responsable de cada tarea, vistas «Asignadas a mí» y «Sin asignar», y botón «Asignármela».
- Fechas límite, con avisos de tareas atrasadas, de hoy y próximas, y prioridades.
- Agrupación por fecha, proyecto, prioridad o responsable.
- Búsqueda en todas las tareas que puedes ver.
- Deshacer al completar o borrar.
- Tema claro y oscuro, y diseño adaptado al móvil.

Atajos de teclado: `N` para crear una tarea y `/` para buscar.

## Usuarios y roles

La primera vez entras como «Administrador». En **Equipo** puedes cambiarle el nombre y añadir al resto; arriba a la izquierda eliges quién está usando la aplicación.

| | Administrador | Miembro | Invitado |
| --- | --- | --- | --- |
| Gestionar usuarios y proyectos | Sí | No | No |
| Ver proyectos | Todos | Donde participa | Donde participa |
| Crear, editar y asignar tareas | Sí | En sus proyectos | No |
| Comentar | Sí | Sí | Sí |

Una tarea sin proyecto la ven quien la creó, su responsable y los administradores.

> **Los roles organizan, pero no protegen.** No hay contraseñas ni servidor: cualquiera que use este navegador puede cambiar de usuario y ver los datos. Tampoco se comparten entre equipos. Para eso hará falta una base de datos con inicio de sesión, que es el siguiente paso.

## Dónde se guardan los datos

Solo en tu navegador: no se envían a ningún servidor ni se sincronizan entre dispositivos. Si borras los datos de navegación, se pierden. Usa **Exportar copia** e **Importar** para conservarlos o llevarlos a otro ordenador; la copia incluye los adjuntos. Solo los administradores pueden hacerlo.

Si ya usabas la versión anterior, tus tareas y proyectos se conservan y pasan al primer administrador.

## Qué se ve en esta clase

1. Pedir una aplicación en lenguaje natural y dejar que Claude Code proponga la tecnología.
2. Probar el resultado y resolver dudas sobre la marcha.
3. Generar el archivo `CLAUDE.md` con el comando `/init`, para que Claude entienda el proyecto en futuras sesiones.
4. Publicar el proyecto en GitHub.

## Archivos

| Archivo | Contenido |
| --- | --- |
| `index.html` | Estructura de la página |
| `css/` | Diseño |
| `js/core/` | Constantes, utilidades y puntos de extensión |
| `js/data/` | Forma de los datos y almacenamiento |
| `js/domain/` | Permisos y acciones |
| `js/ui/` | Interfaz común |
| `js/features/` | Una funcionalidad por archivo |
| `tests/` y `scripts/test.ps1` | Pruebas automáticas, con Chrome o Edge |
| `CLAUDE.md` | Guía del proyecto para Claude Code |

Hecho con HTML, CSS y JavaScript, sin librerías.
