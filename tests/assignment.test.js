'use strict';

/* Asignación de tareas */
{
  const QUICK = '#quick-add [name=assigneeId]';
  const FIELD = '#task-form [name=assigneeId]';
  const optionsOf = (app, selector) => [...app.find(selector).options].map(o => o.textContent);
  const storedTask = (app, id) => app.stored().tasks.find(t => t.id === id);
  const link = (app, key) => app.text(`[data-focus="nav-${key}"]`);

  /** Tarea completada por Diego, que ya no tiene acceso a «Web». */
  function withFormerAssignee() {
    const data = fixture();
    Object.assign(data.tasks[0], { assigneeId: 'diego', doneAt: 5 });
    return data;
  }

  test('asignación: se elige responsable al crear y persiste', async () => {
    const app = await openApp({ data: fixture() });
    equal(optionsOf(app, QUICK), ['Sin asignar', 'Ana Ruiz (yo)', 'Bruno Gil', 'Diego Mar'], 'sin la invitada');
    app.fill('#quick-add [name=title]', 'Nueva');
    app.fill('#quick-add [name=projectId]', 'web');
    app.fill(QUICK, 'bruno');
    app.submit('#quick-add');
    await app.until(() => app.stored().tasks.length === 5);
    await app.reload();
    equal(app.stored().tasks[4].assigneeId, 'bruno');
    equal(app.text(`[data-task="${app.stored().tasks[4].id}"] .assign-name`), 'Bruno Gil');
  });

  test('asignación: al cambiar de proyecto se vacía solo si no tiene acceso', async () => {
    const app = await openApp({ data: fixture() });
    app.fill(QUICK, 'diego');
    app.fill('#quick-add [name=projectId]', 'web');
    equal(app.find(QUICK).value, '');
    app.fill(QUICK, 'bruno');
    app.fill('#quick-add [name=projectId]', '');
    equal(app.find(QUICK).value, 'bruno');
  });

  test('asignación: se cambia en la pantalla de tarea', async () => {
    const app = await openApp({ data: fixture(), hash: 't-de-bruno' });
    equal(app.find(FIELD).value, 'bruno');
    app.fill(FIELD, 'ana');
    app.submit('#task-form');
    await app.until(() => storedTask(app, 'de-bruno').assigneeId === 'ana');
    await app.reload();
    equal(app.find(FIELD).value, 'ana');
    app.fill(FIELD, '');
    app.submit('#task-form');
    await app.until(() => storedTask(app, 'de-bruno').assigneeId === '');
  });

  test('asignación: conserva al responsable sin acceso de una tarea completada', async () => {
    const app = await openApp({ data: withFormerAssignee(), hash: 't-libre' });
    equal(app.find(FIELD).selectedOptions[0].textContent, 'Diego Mar (sin acceso)');
    assert(app.find('#task-form [type=submit]').disabled, 'abrirla no es un cambio');
    assert(!app.visible('[data-focus="task-assign-me"]'));
    app.fill('#task-form [name=notes]', 'Una nota');
    app.submit('#task-form');
    await app.until(() => storedTask(app, 'libre').notes === 'Una nota');
    equal(storedTask(app, 'libre').assigneeId, 'diego');
    app.fill('#task-form [name=projectId]', 'privado');
    equal(app.find(FIELD).value, '', 'en otro proyecto ya no vale');
    app.submit('#task-form');
    await app.until(() => storedTask(app, 'libre').projectId === 'privado');
    equal(storedTask(app, 'libre').assigneeId, '');
  });

  test('asignación: probar otro proyecto y volver no pierde al responsable', async () => {
    const app = await openApp({ data: fixture(), hash: 't-de-bruno' });
    const project = '#task-form [name=projectId]';
    app.fill(project, 'privado');
    equal(app.find(FIELD).value, '');
    app.fill(project, 'web');
    equal([app.find(FIELD).value, app.find('#task-form [type=submit]').disabled], ['bruno', true]);
    app.fill(FIELD, '');
    app.fill(project, 'privado');
    app.fill(project, 'web');
    equal(app.find(FIELD).value, '', 'vaciarlo a mano se respeta');

    const former = await openApp({ data: withFormerAssignee(), hash: 't-libre' });
    former.fill(project, 'privado');
    former.fill(project, 'web');
    equal([former.find(FIELD).value, former.find('#task-form [type=submit]').disabled], ['diego', true]);
  });

  test('asignación: el diálogo no pisa lo que se haya asignado mientras tanto', async () => {
    const app = await openApp({ data: fixture() });
    app.click('[data-focus="assign-other-libre"]');
    await app.get("assignTask('libre', 'ana')");
    app.click('.assign-people [data-user="bruno"]');
    await app.until(() => app.visible('#toast'));
    equal(app.text('#toast span'), 'Esta tarea ya no está disponible para asignar.');
    equal(storedTask(app, 'libre').assigneeId, 'ana');
  });

  test('asignación: el foco no se pierde al repintar ni al vaciar la lista', async () => {
    const data = fixture();
    data.tasks = [data.tasks[0]];
    const app = await openApp({ data, hash: 't-libre' });
    app.find(FIELD).focus();
    app.get('render()');
    equal(app.document.activeElement.name, 'assigneeId');
    await app.go('sin-asignar');
    app.find('[data-focus="assign-me-libre"]').focus();
    app.click('[data-focus="assign-me-libre"]');
    await app.until(() => app.document.activeElement.dataset.focus === 'nav-sin-asignar');
  });

  test('asignación: «Asignármela» en la lista', async () => {
    const app = await openApp({ data: fixture(), userId: 'bruno', hash: 'p-web' });
    assert(!app.visible('[data-focus="assign-me-de-bruno"]'), 'ya tiene responsable');
    app.find('[data-focus="assign-me-libre"]').focus();
    app.click('[data-focus="assign-me-libre"]');
    await app.until(() => app.document.activeElement.dataset.focus === 'task-libre');
    equal([storedTask(app, 'libre').assigneeId, app.window.location.hash], ['bruno', '#p-web']);
    assert(!app.visible('[data-focus="assign-me-libre"]'));
    equal(app.text('#toast span'), 'Asignada a Bruno Gil');
    await app.reload();
    equal(app.text('[data-task="libre"] .assign-name'), 'Bruno Gil');
  });

  test('asignación: a otra persona sin salir de la lista', async () => {
    const app = await openApp({ data: fixture(), hash: 'sin-asignar' });
    const opener = '[data-focus="assign-other-libre"]';
    app.find(opener).focus();
    app.click(opener);
    equal(app.$$('.assign-people button').map(b => b.dataset.user), ['bruno'], 'solo quien tiene acceso, sin mí');
    app.click('.assign-dialog footer button');
    await app.until(() => !app.$('.assign-dialog'));
    equal(app.document.activeElement.dataset.focus, 'assign-other-libre');
    equal(storedTask(app, 'libre').assigneeId, '');
    app.click(opener);
    app.click('.assign-people [data-user="bruno"]');
    await app.until(() => storedTask(app, 'libre').assigneeId === 'bruno' && !app.$('.assign-dialog'));
    equal([app.window.location.hash, app.$$('.task').length], ['#sin-asignar', 2]);
    await app.until(() => app.document.activeElement.dataset.focus === 'task-secreta');
    await app.reload();
    equal(storedTask(app, 'libre').assigneeId, 'bruno');
    assert(!app.visible('[data-focus="assign-other-secreta"]'), 'sin nadie más no se ofrece');
  });

  test('asignación: no se ofrece en completadas ni a invitados', async () => {
    const data = fixture();
    data.tasks[0].doneAt = 5;
    let app = await openApp({ data, hash: 'completadas' });
    equal([app.$$('.task').length, app.$$('.assign-actions').length], [1, 0]);
    app = await openApp({ data: fixture(), userId: 'carla', hash: 'p-web' });
    equal([app.$$('.task').length, app.$$('.assign-actions').length], [2, 0]);
    await app.go('t-libre');
    assert(!app.visible('[data-focus="task-assign-me"]'));
    assert(app.find(FIELD).matches(':disabled'));
  });

  test('asignación: «Asignármela» en la tarea no pierde cambios sin guardar', async () => {
    const app = await openApp({ data: fixture(), hash: 't-libre' });
    app.fill('#task-form [name=title]', 'A medias');
    app.fill(FIELD, 'bruno');
    app.click('[data-focus="task-assign-me"]');
    await app.until(() => app.find(FIELD).value === 'ana');
    equal([storedTask(app, 'libre').title, storedTask(app, 'libre').assigneeId], ['Tarea libre', 'ana']);
    equal(app.find('#task-form [name=title]').value, 'A medias');
    equal(app.get('taskFormChanges()'), { title: 'A medias' });
    assert(!app.visible('[data-focus="task-assign-me"]'));
    app.submit('#task-form');
    await app.until(() => storedTask(app, 'libre').title === 'A medias');
    equal(storedTask(app, 'libre').assigneeId, 'ana');
  });

  test('asignación: «Asignármela» en la tarea no deja cambios pendientes', async () => {
    const app = await openApp({ data: fixture(), hash: 't-libre' });
    app.click('[data-focus="task-assign-me"]');
    await app.until(() => app.document.activeElement.name === 'assigneeId');
    equal(app.find(FIELD).value, 'ana');
    assert(app.find('#task-form [type=submit]').disabled);
    await app.go('todas');
    equal(app.confirms.length, 0);
  });

  test('asignación: «Asignadas a mí» filtra y se hereda al crear', async () => {
    const app = await openApp({ data: fixture(), userId: 'bruno', hash: 'asignadas-a-mi' });
    equal([app.text('#title'), app.$$('.task').length, link(app, 'asignadas-a-mi')], ['Asignadas a mí', 1, 'Asignadas a mí1']);
    equal(app.find(QUICK).value, 'bruno');
    app.fill('#quick-add [name=title]', 'Para mí');
    app.submit('#quick-add');
    await app.until(() => app.$$('.task').length === 2);
    equal(app.stored().tasks[4].assigneeId, 'bruno');
    equal(app.find(QUICK).value, 'bruno', 'sigue heredándose');
    await app.get("setCurrentUser('diego')");
    equal([app.$$('.task').length, app.find(QUICK).value], [0, 'diego']);
    await app.go('todas');
    equal(app.find(QUICK).value, '');
  });

  test('asignación: «Sin asignar» solo tiene pendientes libres', async () => {
    const data = fixture();
    data.tasks[3].doneAt = 5;
    const app = await openApp({ data, hash: 'sin-asignar' });
    equal(app.$$('.task').map(row => row.dataset.task), ['libre', 'secreta']);
    equal(link(app, 'sin-asignar'), 'Sin asignar2');
  });

  test('asignación: agrupar por responsable', async () => {
    const data = fixture();
    data.users[3].name = 'Bruno Gil';
    data.tasks[2].assigneeId = 'ana';
    data.tasks[3].assigneeId = 'diego';
    const app = await openApp({ data });
    app.fill('#group', 'assignee');
    const heads = () => app.$$('.group-head').map(el => el.textContent);
    const expected = ['Ana Ruiz (yo)1', 'Bruno Gil1', 'Bruno Gil1', 'Sin asignar1'];
    equal(heads(), expected, 'dos personas con el mismo nombre no se mezclan');
    await app.reload();
    equal(heads(), expected);
  });
}
