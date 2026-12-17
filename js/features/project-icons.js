'use strict';

/* Iconos de proyecto. Todo va dentro de un bloque para no compartir nombres con otros scripts. */
{
  /** Trazado de una circunferencia, para describir cada icono con un único `path`. */
  const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;

  /** Catálogo cerrado, dibujado en una cuadrícula de 24x24. La clave se guarda en el proyecto: no se puede cambiar. */
  const ICONS = {
    work: { name: 'Trabajo', path: 'M3.5 8h17v11.5h-17zM8.5 8V4.5h7V8M3.5 13h17' },
    team: { name: 'Equipo', path: `${circle(9, 8, 3.5)}M2.5 20c0-4 2.5-6.5 6.5-6.5s6.5 2.5 6.5 6.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.2c2 1 3 3 3 5.8` },
    goal: { name: 'Objetivo', path: circle(12, 12, 9) + circle(12, 12, 4.5) + 'M12 12h.01' },
    reports: { name: 'Informes', path: 'M4 3.5v17h17M8.5 16v-4M13 16V7M17.5 16v-6' },
    calendar: { name: 'Calendario', path: 'M4 5.5h16v15H4zM4 10.5h16M8.5 3v4.5M15.5 3v4.5' },
    code: { name: 'Código', path: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14' },
    idea: { name: 'Idea', path: 'M9 17.5c0-2.5-3-3.8-3-7.5a6 6 0 0 1 12 0c0 3.7-3 5-3 7.5zM10 21h4' },
    money: { name: 'Dinero', path: `M2.5 6h19v12h-19z${circle(12, 12, 2.5)}M6 12h.01M18 12h.01` },
    home: { name: 'Casa', path: 'M3 11.5L12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-6h4v6' },
    shopping: { name: 'Compras', path: 'M5 8h14l1 12.5H4zM8.5 11.5V7a3.5 3.5 0 0 1 7 0v4.5' },
    repairs: { name: 'Reparaciones', path: 'M4 4h11c2.5 0 4.5 1.5 5 4.5h-5V10H4zM8 10v11h4V10' },
    food: { name: 'Comida', path: 'M7 3v18M3.5 3v4.5a3.5 3.5 0 0 0 7 0V3M17 21V3c-2.5 1.5-4 4.5-4 8.5 0 1.5 1 2 4 2' },
    health: { name: 'Salud', path: 'M12 20l-7.5-7.5a4.7 4.7 0 0 1 6.6-6.7l.9.9.9-.9a4.7 4.7 0 0 1 6.6 6.7z' },
    sport: { name: 'Deporte', path: 'M7 6.5v11M17 6.5v11M3.5 9.5v5M20.5 9.5v5M7 12h10' },
    travel: { name: 'Viaje', path: 'M12 2.5c1.2 0 1.8 1.2 1.8 2.6V9l7.2 4.5v2l-7.2-2v4l2.2 2V21l-4-1-4 1v-1.5l2.2-2v-4L3 15.5v-2L10.2 9V5.1c0-1.4.6-2.6 1.8-2.6z' },
    study: { name: 'Estudio', path: 'M12 5L2 9.5 12 14l10-4.5zM6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5M22 9.5V15' },
    reading: { name: 'Lectura', path: 'M12 6.5c-2-1.5-5-2-9-2V18c4 0 7 .5 9 2 2-1.5 5-2 9-2V4.5c-4 0-7 .5-9 2zV20' },
    music: { name: 'Música', path: `M9 18V5.5l11-2V16${circle(6, 18, 3)}${circle(17, 16, 3)}` },
    art: { name: 'Arte', path: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.6-1.5.3-2.8 2-2.8H18c1.8 0 3-1.5 3-3.8C21 7 17 3 12 3zM7.5 12h.01M10 7.5h.01M15 7.5h.01' },
    photo: { name: 'Fotografía', path: `M3 7.5h4.5L9 5h6l1.5 2.5H21v12H3z${circle(12, 13, 3.5)}` },
    games: { name: 'Juegos', path: 'M7.5 7h9a5.5 5.5 0 0 1 5.4 6.5l-.6 3a2.5 2.5 0 0 1-4.4 1L15 15H9l-1.9 2.5a2.5 2.5 0 0 1-4.4-1l-.6-3A5.5 5.5 0 0 1 7.5 7zM8 9.5v3M6.5 11h3M16 11h.01' },
    nature: { name: 'Naturaleza', path: 'M12 21v-9c0-4.5-3-7-8.5-7 0 4.5 3 7 8.5 7M12 15c0-4 2.5-6 8.5-6 0 4-2.5 6-8.5 6' },
    pets: { name: 'Mascotas', path: `M12 12.5c-3 0-5.5 3-5.5 5.2 0 1.6 1.3 2.3 2.6 2.3 1.1 0 1.8-.5 2.9-.5s1.8.5 2.9.5c1.3 0 2.6-.7 2.6-2.3 0-2.2-2.5-5.2-5.5-5.2z${circle(4.5, 11, 1.3)}${circle(9, 6, 1.5)}${circle(15, 6, 1.5)}${circle(19.5, 11, 1.3)}` },
    gift: { name: 'Regalo', path: 'M4 12v8.5h16V12M2.5 8h19v4h-19zM12 8v12.5M12 8C9 8 7 7 7 5.2 7 3 11 2.5 12 8c1-5.5 5-5 5-2.8C17 7 15 8 12 8' },
  };

  /** Decorativo: el nombre del proyecto o de la opción va siempre al lado o en la etiqueta. */
  const drawIcon = (key, color) =>
    svg('svg', { class: 'project-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', style: color && `--c:${color}` },
      svg('path', { d: ICONS[key].path }));

  // hasOwn y no `in`: una copia importada puede traer claves como «constructor».
  const isIcon = key => Object.hasOwn(ICONS, key);

  extend('projectMarks', {
    key: 'icon',
    render: project => (isIcon(project.icon) ? drawIcon(project.icon, project.color) : null),
  });

  /* ---------- Selector del diálogo de proyecto ---------- */

  const swatches = $('#swatches');
  const applyColor = picker => picker.style.setProperty('--c', $(':checked', swatches).value);
  const radio = (value, selected, label) =>
    h('input', { type: 'radio', name: 'icon', value, checked: value === selected, 'aria-label': label });

  function renderPicker(project) {
    const selected = project?.icon || '';
    // Un icono desconocido (de una versión más nueva) se ve como «Sin icono», pero no se pierde al guardar otros cambios.
    const none = isIcon(selected) ? '' : selected;
    const picker = h('fieldset', { class: 'icon-picker' },
      h('legend', {}, 'Icono'),
      h('div', { class: 'icon-picker-options' },
        h('label', { class: 'icon-picker-none' },
          radio(none, selected),
          h('span', { class: 'icon-picker-text' }, h('span', { class: 'dot' }), 'Sin icono')),
        ...Object.entries(ICONS).map(([key, { name }]) =>
          h('label', { title: name }, radio(key, selected, name), drawIcon(key)))));
    applyColor(picker);
    return picker;
  }

  swatches.addEventListener('change', () => applyColor($('.icon-picker')));

  extend('projectSections', {
    key: 'icon',
    order: 10,
    render: renderPicker,
    read: picker => ({ icon: $(':checked', picker).value }),
  });
}
