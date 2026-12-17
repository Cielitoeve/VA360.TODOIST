'use strict';

/** Marca que identifica a un proyecto. Sin proyecto, o sin extensión que la cambie, es un punto de color. */
function projectMark(project) {
  const custom = project && extensions.projectMarks.at(-1)?.render(project);
  return custom || h('span', { class: 'dot', style: `--c:${project?.color || NO_PROJECT_COLOR}` });
}

/** Iniciales de una persona sobre su color. Es decorativo: el nombre tiene que ir al lado o en una etiqueta. */
function avatar(user) {
  const words = user.name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 && words.at(-1)].filter(Boolean).map(w => [...w][0]).join('');
  return h('span', { class: 'avatar', style: `--c:${user.color}`, title: user.name, 'aria-hidden': 'true' }, initials.toUpperCase());
}
