'use strict';

/* Campos comunes al formulario rápido y a la pantalla de tarea. */

function fillSelects(form) {
  form.elements.projectId.replaceChildren(
    h('option', { value: '' }, 'Sin proyecto'),
    ...visibleProjects().map(p => h('option', { value: p.id }, p.name)));
  form.elements.priority.replaceChildren(
    ...Object.entries(PRIORITIES).map(([value, name]) => h('option', { value }, name)));
}

/** Crea los campos de las extensiones. Se repite al cambiar el proyecto, porque pueden depender de él. */
function mountTaskFields(form, values) {
  const projectId = form.elements.projectId.value;
  $('[data-fields]', form).replaceChildren(...extensions.taskFields.map(field => {
    const control = field.create({ form, projectId, value: values[field.key] ?? '' });
    control.name = field.key;
    return h('label', {}, h('span', { class: 'field-label' }, field.label), control);
  }));
}

function writeTaskForm(form, values) {
  fillSelects(form);
  for (const key of ['title', 'notes', 'projectId', 'due', 'priority']) {
    if (form.elements[key]) form.elements[key].value = values[key] ?? '';
  }
  // El proyecto puede haber desaparecido o dejado de verse.
  if (form.elements.projectId.selectedIndex < 0) form.elements.projectId.value = '';
  mountTaskFields(form, values);
}

function readTaskForm(form) {
  const keys = ['title', 'notes', 'projectId', 'due', 'priority', ...extensions.taskFields.map(f => f.key)];
  return Object.fromEntries(keys.filter(k => form.elements[k]).map(k => [k, form.elements[k].value]));
}

for (const form of [$('#quick-add'), $('#task-form')]) {
  form.elements.projectId.addEventListener('change', () => mountTaskFields(form, readTaskForm(form)));
}
