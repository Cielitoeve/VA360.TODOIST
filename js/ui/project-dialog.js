'use strict';

const projectDialog = $('#project-dialog');
const projectForm = $('form', projectDialog);
let editingProject = null;
/** Nodo de cada sección de las extensiones, por clave. */
let projectSectionNodes = {};

$('#swatches').append(...Object.entries(COLORS).map(([value, name]) =>
  h('input', { type: 'radio', name: 'color', value, style: `--c:${value}`, 'aria-label': name, title: name })));

function openProject(project = null) {
  const used = state.projects.map(p => p.color);
  editingProject = project;
  $('#project-dialog-title').textContent = project ? 'Editar proyecto' : 'Nuevo proyecto';
  $('[data-delete]', projectDialog).hidden = !project;
  projectForm.elements.name.value = project?.name || '';
  projectForm.elements.color.value = project?.color
    || Object.keys(COLORS).find(c => !used.includes(c)) || Object.keys(COLORS)[0];
  projectSectionNodes = Object.fromEntries(extensions.projectSections.map(s => [s.key, s.render(project)]));
  $('#project-extra').replaceChildren(...Object.values(projectSectionNodes));
  projectDialog.showModal();
}

projectForm.addEventListener('submit', async event => {
  event.preventDefault();
  const project = editingProject;
  const { name, color } = projectForm.elements;
  const values = { name: name.value, color: color.value };
  for (const section of extensions.projectSections) Object.assign(values, section.read(projectSectionNodes[section.key]));
  if (project && extensions.projectSections.some(s => s.confirm && !s.confirm(project, values))) return;
  // Solo lo modificado, para no deshacer lo que se haya cambiado en otra pestaña.
  const changes = Object.fromEntries(Object.entries(values).filter(([key, value]) =>
    JSON.stringify(value) !== JSON.stringify(project?.[key])));
  let id = project?.id;
  const saved = await attempt(async () => {
    if (project) await updateProject(id, changes);
    else id = await createProject(values);
  });
  if (!saved) return;
  projectDialog.close();
  if (project) resetQuickAdd();
  else location.hash = `p-${id}`;
});

$('[data-delete]', projectDialog).addEventListener('click', async () => {
  projectDialog.close();
  await attempt(() => deleteProject(editingProject.id));
  resetQuickAdd();
});
$('[data-close]', projectDialog).addEventListener('click', () => projectDialog.close());
$('#new-project').addEventListener('click', () => openProject());
$('#edit-project').addEventListener('click', () => openProject(currentView().project));
