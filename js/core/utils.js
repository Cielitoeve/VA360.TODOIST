'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Crea un elemento. El texto se inserta siempre como texto, nunca como HTML. */
function h(tag, props = {}, ...children) {
  return build(document.createElement(tag), props, children);
}

/** Como h(), pero para elementos SVG. */
function svg(tag, props = {}, ...children) {
  return build(document.createElementNS('http://www.w3.org/2000/svg', tag), props, children);
}

function build(el, props, children) {
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.filter(c => c != null && c !== false));
  return el;
}

// Las fechas límite son cadenas AAAA-MM-DD en hora local: se comparan y ordenan como texto.
function toISO(date) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
function today(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return toISO(d);
}
function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(value + 'T00:00').getTime());
}
function formatDate(iso) {
  if (iso === today(-1)) return 'Ayer';
  if (iso === today()) return 'Hoy';
  if (iso === today(1)) return 'Mañana';
  const date = new Date(iso + 'T00:00');
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('es-ES', {
    weekday: 'short', day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric',
  });
}
/** Fecha y hora de un timestamp: "Hoy, 10:32". */
function formatDateTime(timestamp) {
  const date = new Date(timestamp);
  return `${formatDate(toISO(date))}, ${date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
}
/** Clase CSS de una fecha límite: atrasada, de hoy o ninguna. Sirve para tareas y subtareas. */
function dueClass(item) {
  if (item.doneAt || !item.due) return '';
  return item.due < today() ? 'late' : item.due === today() ? 'today' : '';
}

/** Minúsculas y sin acentos, para que "reunion" encuentre "Reunión". */
const fold = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
