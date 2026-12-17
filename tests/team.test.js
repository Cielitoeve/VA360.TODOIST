'use strict';

/* Usuarios y sesión */

const openTeam = options => openApp({ data: fixture(), userId: 'ana', hash: 'equipo', ...options });
const storedUser = (app, id) => app.stored().users.find(u => u.id === id);
const rowText = (app, id) => app.text(`[data-user="${id}"]`);

test('equipo: se cambia de usuario y se recuerda al recargar', async () => {
  const app = await openApp({ data: fixture(), userId: 'ana', hash: 'p-privado' });
  equal(app.text('.team-name'), 'Ana Ruiz');
  app.fill('[data-focus="team-switch"]', 'bruno');
  await app.until(() => app.text('.team-name') === 'Bruno Gil');
  equal(app.text('.team-role-name'), 'Miembro');
  equal(app.document.activeElement.dataset.focus, 'team-switch', 'conserva el foco');
  equal(app.text('#title'), 'Hoy', 'sale de lo que ya no puede ver');
  await app.reload();
  equal([app.text('.team-name'), app.find('[data-focus="team-switch"]').value], ['Bruno Gil', 'bruno']);
});

test('equipo: con un solo usuario no hay selector', async () => {
  const app = await openApp();
  equal(app.text('.team-name'), 'Administrador');
  assert(!app.$('[data-focus="team-switch"]'));
});

test('equipo: cambiar de usuario avisa de lo que está sin guardar', async () => {
  const app = await openApp({ data: fixture(), userId: 'ana', hash: 't-libre' });
  app.fill('#task-form [name=title]', 'A medias');
  app.confirmAnswer = false;
  app.fill('[data-focus="team-switch"]', 'bruno');
  equal([app.confirms.length, app.text('.team-name'), app.find('[data-focus="team-switch"]').value], [1, 'Ana Ruiz', 'ana']);
  equal(app.find('#task-form [name=title]').value, 'A medias');
  app.confirmAnswer = true;
  app.fill('[data-focus="team-switch"]', 'bruno');
  await app.until(() => app.text('.team-name') === 'Bruno Gil');
  equal(app.find('#task-form [name=title]').value, 'Tarea libre');
});

test('equipo: un borrador no pasa de una persona a otra', async () => {
  const app = await openApp({ data: fixture(), userId: 'ana', hash: 't-libre' });
  app.get(`extend('taskSections', { key: 'borrador', title: 'Borrador', render: () => h('input', { 'data-draft': 'borrador' }) }); render()`);
  app.fill('[data-draft="borrador"]', 'Lo escribe Ana');
  app.fill('[data-focus="team-switch"]', 'bruno');
  await app.until(() => app.text('.team-name') === 'Bruno Gil');
  equal([app.confirms.length, app.find('[data-draft="borrador"]').value], [1, '']);
});

test('equipo: la pantalla es solo para administradores', async () => {
  const app = await openTeam({ userId: 'bruno' });
  assert(!app.$('[data-focus="nav-equipo"]') && !app.$('.team-page'));
  equal(app.text('#title'), 'Hoy');
  app.fill('[data-focus="team-switch"]', 'ana');
  await app.until(() => app.visible('.team-page'));
  assert(app.visible('[data-focus="nav-equipo"]'));
});

test('equipo: la lista muestra rol y proyectos', async () => {
  const app = await openTeam();
  equal(app.$$('.team-user').length, 4);
  assert(rowText(app, 'ana').includes('2 proyectos') && rowText(app, 'ana').includes('Eres tú'));
  assert(rowText(app, 'bruno').includes('1 proyecto') && rowText(app, 'bruno').includes('Crea y edita tareas'));
  assert(rowText(app, 'diego').includes('ningún proyecto'));
  assert(!app.$('[data-focus="team-active-ana"]'), 'no puede desactivarse a sí misma');
});

test('equipo: alta de un usuario', async () => {
  const app = await openTeam();
  app.click('[data-focus="team-new"]');
  app.fill('#team-dialog [name=name]', '   ');
  app.submit('#team-dialog form');
  await app.until(() => app.visible('.team-error'));
  equal(app.text('.team-error'), 'Escribe un nombre.');
  app.fill('#team-dialog [name=name]', 'Eva Sanz');
  app.click('#team-dialog [name=color][value="#8255d1"]');
  app.click('#team-dialog [name=role][value=guest]');
  app.submit('#team-dialog form');
  await app.until(() => !app.$('#team-dialog'));
  equal(app.document.activeElement.dataset.focus, 'team-new');
  await app.reload();
  const user = app.stored().users.at(-1);
  equal([user.name, user.color, user.role, user.active], ['Eva Sanz', '#8255d1', 'guest', true]);
  assert(rowText(app, user.id).includes('Eva Sanz'));
});

test('equipo: editar, sin que repintar cierre el diálogo ni pierda lo escrito', async () => {
  const app = await openTeam();
  app.click('[data-focus="team-edit-diego"]');
  equal(app.find('#team-dialog [name=role]:checked').value, 'member');
  app.fill('#team-dialog [name=name]', 'Diego Marín');
  app.click('#team-dialog [name=role][value=admin]');
  app.get('render()');
  equal(app.document.activeElement.name, 'name');
  equal(app.find('#team-dialog [name=name]').value, 'Diego Marín');
  app.submit('#team-dialog form');
  await app.until(() => !app.$('#team-dialog'));
  equal(app.document.activeElement.dataset.focus, 'team-edit-diego');
  await app.reload();
  equal([storedUser(app, 'diego').name, storedUser(app, 'diego').role], ['Diego Marín', 'admin']);
});

test('equipo: cancelar no guarda', async () => {
  const app = await openTeam();
  app.click('[data-focus="team-edit-diego"]');
  app.fill('#team-dialog [name=name]', 'Otro');
  app.click('#team-dialog footer button[type=button]');
  await app.until(() => !app.$('#team-dialog'));
  equal(storedUser(app, 'diego').name, 'Diego Mar');
});

test('equipo: el último administrador no puede dejar de serlo', async () => {
  const app = await openTeam();
  app.click('[data-focus="team-edit-ana"]');
  app.click('#team-dialog [name=role][value=member]');
  app.submit('#team-dialog form');
  await app.until(() => app.visible('.team-error'));
  assert(app.text('.team-error').includes('al menos un administrador'));
  equal(storedUser(app, 'ana').role, 'admin');
});

test('equipo: quien deja de ser administrador sale de la pantalla', async () => {
  const data = fixture();
  data.users[3].role = 'admin';
  const app = await openTeam({ data });
  app.click('[data-focus="team-edit-ana"]');
  app.click('#team-dialog [name=role][value=member]');
  app.submit('#team-dialog form');
  await app.until(() => !app.$('#team-dialog'));
  assert(app.visible('#list-page') && !app.$('.team-page'));
  equal(app.text('.team-role-name'), 'Miembro');
});

test('equipo: desactivar confirma si hay tareas pendientes, y se puede reactivar', async () => {
  const app = await openTeam();
  app.confirmAnswer = false;
  app.click('[data-focus="team-active-bruno"]');
  equal(app.confirms, ['Bruno Gil tiene una tarea pendiente que quedará sin asignar. ¿Continuar?']);
  equal(storedUser(app, 'bruno').active, true);
  app.confirmAnswer = true;
  app.click('[data-focus="team-active-bruno"]');
  await app.until(() => app.visible('.team-inactive [data-user="bruno"]'));
  equal(app.stored().tasks[1].assigneeId, '');
  assert(!app.$('[data-focus="team-switch"] [value=bruno]'), 'ya no se puede elegir');
  await app.reload();
  app.click('.team-inactive [data-focus="team-active-bruno"]');
  await app.until(() => !app.$('.team-inactive'));
  equal([storedUser(app, 'bruno').active, app.confirms.length], [true, 2]);
});

test('equipo: bajar a invitado confirma solo si hay tareas pendientes', async () => {
  const app = await openTeam();
  const demote = id => {
    app.click(`[data-focus="team-edit-${id}"]`);
    app.click('#team-dialog [name=role][value=guest]');
    app.submit('#team-dialog form');
  };
  app.confirmAnswer = false;
  demote('bruno');
  equal([app.confirms.length, storedUser(app, 'bruno').role], [1, 'member']);
  assert(app.visible('#team-dialog'), 'sigue abierto para corregir');
  app.confirmAnswer = true;
  app.submit('#team-dialog form');
  await app.until(() => !app.$('#team-dialog'));
  equal([storedUser(app, 'bruno').role, app.stored().tasks[1].assigneeId], ['guest', '']);
  demote('diego');
  await app.until(() => !app.$('#team-dialog'));
  equal([storedUser(app, 'diego').role, app.confirms.length], ['guest', 2]);
});

test('equipo: una tarea a medio escribir no pasa de una persona a otra', async () => {
  const app = await openTeam({ hash: 'todas' });
  app.fill('#quick-add [name=title]', 'Lo escribe Ana');
  app.fill('[data-focus="team-switch"]', 'bruno');
  await app.until(() => app.text('.team-name') === 'Bruno Gil');
  equal([app.confirms.length, app.find('#quick-add [name=title]').value], [1, '']);
});

test('equipo: guardar solo toca lo modificado', async () => {
  const app = await openTeam();
  app.click('[data-focus="team-edit-diego"]');
  app.fill('#team-dialog [name=name]', 'Diego Marín');
  // Otra pestaña lo baja a invitado mientras el diálogo está abierto.
  const data = app.stored();
  data.users.find(u => u.id === 'diego').role = 'guest';
  localStorage.setItem(TEST_PREFIX, JSON.stringify(data));
  await app.get('reload()');
  app.submit('#team-dialog form');
  await app.until(() => !app.$('#team-dialog'));
  equal([storedUser(app, 'diego').name, storedUser(app, 'diego').role], ['Diego Marín', 'guest']);
});
