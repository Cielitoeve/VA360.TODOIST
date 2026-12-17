'use strict';

/* Recorridos por la interfaz común, manejando los controles reales. */

test('app: primer uso, crear una tarea y recargar', async () => {
  const app = await openApp({ hash: '' });
  equal(app.text('#title'), 'Hoy');
  app.fill('#quick-add [name=title]', 'Comprar pan');
  app.submit('#quick-add');
  await app.until(() => app.$('.task-title')?.textContent === 'Comprar pan');
  await app.until(() => app.find('#quick-add [name=title]').value === '');
  equal(app.document.activeElement.name, 'title');
  await app.reload();
  equal(app.$$('.task-title').length, 1);
});

test('app: completar y deshacer', async () => {
  const app = await openApp({ data: fixture() });
  app.click('[data-focus="check-libre"]');
  await app.until(() => app.visible('#toast button'));
  assert(app.stored().tasks[0].doneAt > 0);
  app.click('#toast button');
  equal(app.stored().tasks[0].doneAt, 0);
  equal(app.$$('.task').length, 4);
});

test('tarea: se edita en su pantalla', async () => {
  const app = await openApp({ data: fixture(), hash: 'p-web' });
  app.click('[data-focus="task-libre"]');
  await app.until(() => app.visible('#task-form'));
  equal(app.window.location.hash, '#t-libre');
  equal(app.find('#task-form [name=title]').value, 'Tarea libre');
  assert(app.find('#task-form [type=submit]').disabled, 'sin cambios no se guarda');
  app.fill('#task-form [name=title]', 'Nuevo título');
  app.fill('#task-form [name=due]', '2030-05-06');
  app.fill('#task-form [name=priority]', '2');
  app.submit('#task-form');
  await app.until(() => app.stored().tasks[0].title === 'Nuevo título');
  equal([app.stored().tasks[0].due, app.stored().tasks[0].priority], ['2030-05-06', 2]);
  await app.reload();
  equal(app.find('#task-form [name=title]').value, 'Nuevo título');
});

test('tarea: avisa al salir con cambios sin guardar', async () => {
  const app = await openApp({ data: fixture(), hash: 't-libre' });
  app.fill('#task-form [name=title]', 'A medias');
  await app.get("addComment('libre', 'otro cambio')");
  equal(app.find('#task-form [name=title]').value, 'A medias', 'repintar no lo borra');
  app.confirmAnswer = false;
  await app.go('todas');
  equal([app.window.location.hash, app.confirms.length], ['#t-libre', 1]);
  equal(app.find('#task-form [name=title]').value, 'A medias');
  app.confirmAnswer = true;
  await app.go('todas');
  assert(app.visible('#list'));
  equal(app.stored().tasks[0].title, 'Tarea libre');
});

test('tarea: eliminar vuelve a la lista y se puede deshacer', async () => {
  const app = await openApp({ data: fixture(), hash: 'p-web' });
  await app.go('t-libre');
  app.click('[data-focus="task-delete"]');
  await app.until(() => app.window.location.hash === '#p-web' && app.visible('#list'));
  equal(app.$$('.task').length, 1);
  app.click('#toast button');
  equal(app.$$('.task').length, 2);
});

test('tarea: sin acceso se responde como si no existiera', async () => {
  const app = await openApp({ data: fixture(), userId: 'bruno', hash: 't-secreta' });
  assert(app.visible('#task-missing') && !app.visible('#task-form'));
  assert(!app.document.body.textContent.includes('Tarea secreta'));
  await app.go('p-privado');
  equal(app.text('#title'), 'Hoy');
});

test('búsqueda: respeta los permisos y sigue al volver de una tarea', async () => {
  const app = await openApp({ data: fixture(), userId: 'bruno' });
  app.fill('#search', 'TAREA');
  equal(app.$$('.task').length, 2);
  app.click('[data-focus="task-libre"]');
  await app.until(() => app.visible('#task-form'));
  app.click('#task-back');
  await app.until(() => app.visible('#list'));
  equal([app.find('#search').value, app.$$('.task').length], ['TAREA', 2]);
});

test('roles: la invitada no ve controles de edición', async () => {
  const app = await openApp({ data: fixture(), userId: 'carla', hash: 'p-web' });
  for (const selector of ['#quick-add', '#new-project', '#edit-project', '#backup']) assert(!app.visible(selector), selector);
  assert(app.find('[data-focus="check-libre"]').disabled);
  await app.go('t-libre');
  assert(app.find('#task-form [name=title]').matches(':disabled'));
  equal(app.$$('#task-actions button').length, 0);
});

test('proyectos: crear, editar y eliminar', async () => {
  const app = await openApp({ data: fixture() });
  app.click('#new-project');
  app.fill('#project-dialog [name=name]', 'Nuevo');
  app.submit('#project-dialog form');
  await app.until(() => app.$('#title').textContent === 'Nuevo');
  app.click('#edit-project');
  app.fill('#project-dialog [name=name]', 'Otro');
  app.submit('#project-dialog form');
  await app.until(() => app.$('#title').textContent === 'Otro');
  await app.go('p-web');
  app.click('#edit-project');
  app.click('#project-dialog [data-delete]');
  await app.until(() => !app.stored().projects.some(p => p.id === 'web'));
  equal(app.stored().tasks[0].projectId, '');
});

test('copia: se exporta e importa completa', async () => {
  const app = await openApp({ data: fixture() });
  const backup = JSON.parse(JSON.stringify(await app.get('buildBackup()')));
  await app.get("deleteTask('libre')");
  app.window.backup = backup;
  await app.get('restoreBackup(backup, normalize(backup))');
  equal(app.stored().tasks.length, 4);
});

test('avisos: un error al guardar no lo tapa el aviso de éxito', async () => {
  const app = await openApp({ data: fixture(), hash: 't-libre' });
  app.get("repository.save = async () => { throw new Error('lleno'); }");
  app.fill('#task-form [name=title]', 'Otro');
  app.submit('#task-form');
  await app.until(() => app.visible('#toast'));
  await wait(50);
  assert(app.text('#toast').includes('No se ha podido guardar'));
});

test('avisos: se ven por encima de un diálogo', async () => {
  const app = await openApp({ data: fixture() });
  app.click('#new-project');
  app.get("toast('Aviso')");
  const box = app.find('#toast').getBoundingClientRect();
  // Lo de fuera de un diálogo modal no recibe el puntero, así que se mira la capa y no el elemento bajo el punto.
  assert(app.$('#toast').matches(':popover-open') && box.bottom <= 900 && box.width > 0);
});

test('sin guardar: un comentario a medias avisa al pasar a otra tarea y no viaja con ella', async () => {
  const app = await openApp({ data: fixture(), hash: 't-libre' });
  app.fill('.comments-field', 'A medias');
  app.confirmAnswer = false;
  await app.go('t-de-bruno');
  equal([app.window.location.hash, app.find('.comments-field').value], ['#t-libre', 'A medias']);
  app.confirmAnswer = true;
  await app.go('t-de-bruno');
  equal([app.find('.comments-field').value, app.confirms.length], ['', 2]);
});

test('otra pestaña: sus cambios no borran lo elegido en el formulario rápido', async () => {
  const app = await openApp({ data: fixture() });
  app.fill('#quick-add [name=projectId]', 'web');
  app.fill('#quick-add [name=assigneeId]', 'bruno');
  app.fill('#quick-add [name=priority]', '3');
  const data = fixture();
  data.tasks[0].title = 'Cambiada fuera';
  localStorage.setItem('todo-app-prueba', JSON.stringify(data));
  await app.until(() => app.document.body.textContent.includes('Cambiada fuera'));
  equal(['projectId', 'assigneeId', 'priority'].map(n => app.find(`#quick-add [name=${n}]`).value), ['web', 'bruno', '3']);
});

test('tarea: avisa si al soltarla se va a dejar de ver', async () => {
  const data = fixture();
  data.tasks[3].assigneeId = 'bruno';
  const app = await openApp({ data, userId: 'bruno', hash: 't-suelta' });
  app.fill('#task-form [name=assigneeId]', '');
  app.confirmAnswer = false;
  app.submit('#task-form');
  equal([app.confirms.length, app.stored().tasks[3].assigneeId], [1, 'bruno']);
  app.confirmAnswer = true;
  app.submit('#task-form');
  await app.until(() => app.visible('#list'));
  equal(app.stored().tasks[3].assigneeId, '');
});

test('recorrido: el equipo completo, de los datos antiguos a la copia', async () => {
  const app = await openApp({ data: { projects: [{ id: 'p1', name: 'Casa', color: '#3f8f3f' }], tasks: [{ id: 't1', title: 'Antigua', projectId: 'p1' }] }, hash: 'equipo' });
  equal(app.stored().projects[0].icon, '', 'un proyecto antiguo no tiene icono');
  for (const [name, role] of [['Marta Gil', 'member'], ['Iván Sol', 'guest']]) {
    app.click('[data-focus="team-new"]');
    app.fill('#team-dialog [name=name]', name);
    app.click(`#team-dialog [name=role][value=${role}]`);
    app.submit('#team-dialog form');
    await app.until(() => !app.$('#team-dialog'));
  }
  const [, marta, ivan] = app.stored().users;

  await app.go('p-p1');
  app.click('#edit-project');
  app.$('#project-dialog [name=icon][value=home]').click();
  for (const { id } of [marta, ivan]) app.$(`#project-dialog .access-members [value="${id}"]`).click();
  app.submit('#project-dialog form');
  await app.until(() => !app.$('#project-dialog').open);
  equal(app.stored().projects[0].icon, 'home');
  assert(app.stored().projects[0].memberIds.includes(ivan.id));

  app.fill('#quick-add [name=title]', 'Para Marta');
  app.fill('#quick-add [name=assigneeId]', marta.id);
  app.submit('#quick-add');
  await app.until(() => app.stored().tasks[1]?.assigneeId === marta.id);
  app.click('[data-focus="assign-me-t1"]');
  await app.until(() => app.stored().tasks[0].assigneeId === app.stored().users[0].id);

  await app.go('t-t1');
  app.fill('[name=title].subtask-input', 'Primer paso');
  app.submit('.subtask-form');
  await app.until(() => app.stored().subtasks.length === 1);
  app.fill('.comments-field', 'Hola, equipo');
  app.submit('.comments-form');
  await app.until(() => app.stored().comments.length === 1);
  const transfer = new app.window.DataTransfer();
  transfer.items.add(new app.window.File(['%PDF-1.4'], 'plano.pdf', { type: 'application/pdf' }));
  const input = app.$('.attachments-zone input');
  input.files = transfer.files;
  input.dispatchEvent(new app.window.Event('change'));
  await app.until(() => app.stored().attachments.length === 1);

  app.window.backup = JSON.parse(JSON.stringify(await app.get('buildBackup()')));
  const before = app.stored();
  await app.get("deleteTask('t1')");
  await app.get(`fileStore.delete('${before.attachments[0].id}')`);
  await app.get('restoreBackup(backup, normalize(backup))');
  equal(app.stored(), before, 'la copia lo recupera todo');
  equal(await (await app.get(`fileStore.get('${before.attachments[0].id}')`)).text(), '%PDF-1.4');

  app.fill('[data-focus="team-switch"]', ivan.id);
  await app.reload();
  await app.until(() => app.visible('[data-focus^="attachment-open-"]'));
  assert(app.$('#task-form fieldset').disabled && !app.$('.attachments-zone') && !app.$('.subtask-form'));
  assert(app.visible('.comments-form'), 'la invitada puede comentar');
  assert(!app.$('[href="#equipo"]') && !app.$('[href="#asignadas-a-mi"]'));
});

test('otra pestaña: cada una conserva su usuario', async () => {
  const app = await openApp({ data: fixture() });
  equal(app.get('currentUser().id'), 'ana');
  const session = 'todo-app-prueba-session';
  localStorage.setItem(session, JSON.stringify({ userId: 'bruno' }));
  const data = fixture();
  data.tasks[0].title = 'Cambiada fuera';
  localStorage.setItem('todo-app-prueba', JSON.stringify(data));
  await app.until(() => app.document.body.textContent.includes('Cambiada fuera'));
  equal(app.get('currentUser().id'), 'ana');
  await app.get("setGroupBy('priority')");
  equal(JSON.parse(localStorage.getItem(session)), { userId: 'bruno', groupBy: 'priority' }, 'agrupar no cambia el usuario guardado');
});

test('otra pestaña: si desactivan a quien la usa, se avisa y se descarta lo que tenía a medias', async () => {
  const app = await openApp({ data: fixture(), userId: 'bruno', hash: 't-libre' });
  app.fill('#task-form [name=title]', 'A medias');
  app.fill('.comments-field', 'De Bruno');
  const data = fixture();
  data.users[1].active = false;
  localStorage.setItem('todo-app-prueba', JSON.stringify(data));
  await app.until(() => app.visible('#toast') && app.text('#toast').includes('Ana Ruiz'));
  equal([app.find('#task-form [name=title]').value, app.find('.comments-field').value], ['Tarea libre', '']);
});
