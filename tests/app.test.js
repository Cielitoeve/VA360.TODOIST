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
