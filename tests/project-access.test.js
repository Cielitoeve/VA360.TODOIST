'use strict';

/* Acceso a proyectos */
{
  const checkbox = id => `#project-dialog .access-option input[value="${id}"]`;
  const members = (app, id = 'web') => app.stored().projects.find(p => p.id === id).memberIds;
  const pendingOf = (app, id) => app.stored().tasks.find(t => t.id === id).assigneeId;

  async function openDialog(options) {
    const app = await openApp({ data: fixture(), hash: 'p-web', ...options });
    app.click('#edit-project');
    return app;
  }
  async function save(app) {
    app.submit('#project-dialog form');
    await app.until(() => !app.$('#project-dialog').open);
  }

  /* ---------- Diálogo ---------- */

  test('acceso: el diálogo muestra a cada usuario activo con su rol', async () => {
    const app = await openDialog();
    const rows = app.$$('.access-option').map(row => {
      const input = row.querySelector('input');
      return [row.querySelector('.access-name').textContent, row.querySelector('.access-role').textContent, input.checked, input.disabled];
    });
    equal(rows, [
      ['Bruno Gil', 'Miembro', true, false],
      ['Carla Paz', 'Invitado', true, false],
      ['Diego Mar', 'Miembro', false, false],
      ['Ana Ruiz', 'Administrador', true, true],
    ]);
    equal(app.$$('.access-option .avatar').length, 4);
    assert(app.text('#access-hint').includes('administradores'));
  });

  test('acceso: dar acceso se guarda y lo nota el usuario', async () => {
    const app = await openDialog();
    app.click(checkbox('diego'));
    await save(app);
    equal(app.confirms, []);
    await app.reload();
    equal(members(app), ['ana', 'bruno', 'carla', 'diego']);
    await app.get("setCurrentUser('diego')");
    assert(app.visible('[data-focus="nav-p-web"]'));
    equal(app.$$('.task').length, 2);
  });

  test('acceso: al quitarlo se avisa de las tareas que quedan sin asignar', async () => {
    const data = fixture();
    data.tasks[0].assigneeId = 'bruno';
    data.tasks.push({ ...data.tasks[1], id: 'hecha', title: 'Hecha', doneAt: 5 });
    const app = await openDialog({ data });
    app.click(checkbox('bruno'));
    app.click(checkbox('carla'));

    app.confirmAnswer = false;
    app.submit('#project-dialog form');
    equal(app.confirms.length, 1);
    assert(app.confirms[0].includes('Bruno Gil: 2 tareas pendientes'), app.confirms[0]);
    assert(!app.confirms[0].includes('Carla'), 'Carla no tiene tareas');
    assert(app.$('#project-dialog').open, 'al cancelar sigue abierto');
    equal([members(app), pendingOf(app, 'libre')], [['ana', 'bruno', 'carla'], 'bruno']);

    app.confirmAnswer = true;
    await save(app);
    equal(members(app), ['ana']);
    equal(['libre', 'de-bruno', 'hecha'].map(id => pendingOf(app, id)), ['', '', 'bruno']);
  });

  test('acceso: quitarlo a quien no tiene tareas no pregunta', async () => {
    const app = await openDialog();
    app.click(checkbox('carla'));
    await save(app);
    equal([app.confirms, members(app)], [[], ['ana', 'bruno']]);
  });

  test('acceso: conserva a inactivos y administradores que ya eran miembros', async () => {
    const data = fixture();
    data.users.push({ ...data.users[1], id: 'eva', name: 'Eva Sol', active: false }, { ...data.users[0], id: 'fran', name: 'Fran Rey' });
    data.projects[0].memberIds.push('eva');
    const app = await openDialog({ data });
    assert(!app.$(checkbox('eva')), 'los inactivos no se muestran');
    assert(app.find(checkbox('fran')).checked);
    app.click(checkbox('carla'));
    await save(app);
    equal(members(app), ['ana', 'bruno', 'eva'], 'Fran no pasa a ser miembro por ser administrador');
  });

  test('acceso: guardar no pisa lo cambiado en otra pestaña', async () => {
    const app = await openDialog();
    await app.get("updateProject('web', { memberIds: ['ana', 'bruno', 'diego'] })");
    app.click(checkbox('bruno'));
    await save(app);
    equal(members(app), ['ana', 'diego']);
  });

  test('acceso: en un proyecto nuevo entran quien lo crea y los elegidos', async () => {
    const app = await openApp({ data: fixture() });
    app.click('#new-project');
    equal(app.$$('.access-option input:checked').map(i => i.value), ['ana']);
    app.fill('#project-dialog [name=name]', 'Nuevo');
    app.click(checkbox('diego'));
    await save(app);
    await app.until(() => app.$('#title').textContent === 'Nuevo');
    equal(app.stored().projects.at(-1).memberIds, ['ana', 'diego']);
  });

  test('acceso: con muchos usuarios se desplaza la lista', async () => {
    const data = fixture();
    for (let i = 0; i < 40; i++) data.users.push({ ...data.users[1], id: `u${i}`, name: `Persona ${i}` });
    const app = await openDialog({ data });
    const list = app.find('.access-list');
    assert(list.scrollHeight > list.clientHeight && list.clientHeight <= 220, 'la lista se desplaza');
    const dialog = app.find('#project-dialog');
    assert(dialog.scrollHeight <= dialog.clientHeight, 'el diálogo no');
  });

  /* ---------- Cabecera ---------- */

  test('acceso: la cabecera nombra a quienes ven el proyecto', async () => {
    const app = await openApp({ data: fixture(), hash: 'p-web' });
    equal(app.find('.access-people').getAttribute('aria-label'), 'Con acceso: Bruno Gil, Carla Paz y Ana Ruiz');
    equal([app.$$('.access-people .avatar').length, app.visible('.access-more')], [3, false]);
    app.fill('#search', 'tarea');
    assert(!app.visible('.access-people'), 'no sale en los resultados');
    await app.go('todas');
    assert(!app.visible('.access-people'), 'ni fuera de un proyecto');
  });

  test('acceso: la cabecera resume a partir de cinco personas', async () => {
    const data = fixture();
    for (let i = 0; i < 4; i++) {
      data.users.push({ ...data.users[1], id: `u${i}`, name: `Persona ${i}` });
      data.projects[0].memberIds.push(`u${i}`);
    }
    const app = await openApp({ data, hash: 'p-web' });
    equal([app.$$('.access-people .avatar').length, app.text('.access-more')], [5, '+2']);
    assert(app.find('.access-people').getAttribute('aria-label').includes('Persona 3'));
  });

  /* ---------- Qué ve cada rol ---------- */

  /** Datos con una tarea completada y otra de hoy en cada proyecto, para comprobar también esas vistas. */
  function roleData() {
    const data = fixture();
    const now = new Date();
    const due = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
    for (const projectId of ['web', 'privado']) {
      data.tasks.push(
        { ...data.tasks[0], id: `hoy-${projectId}`, title: `Tarea de hoy ${projectId}`, projectId, due },
        { ...data.tasks[0], id: `hecha-${projectId}`, title: `Tarea hecha ${projectId}`, projectId, doneAt: 5 });
    }
    return data;
  }

  const WEB = ['libre', 'de-bruno', 'hoy-web'];
  const PRIVATE = ['secreta', 'hoy-privado'];
  const DONE = ['hecha-web', 'hecha-privado'];
  const roles = [
    { id: 'ana', name: 'administradora', projects: ['p-web', 'p-privado'], open: [...WEB, ...PRIVATE, 'suelta'], today: ['hoy-web', 'hoy-privado'], done: DONE, edits: true, creates: true, manages: true },
    { id: 'bruno', name: 'miembro con acceso', projects: ['p-web'], open: WEB, today: ['hoy-web'], done: ['hecha-web'], edits: true, creates: true },
    { id: 'diego', name: 'miembro sin acceso', projects: [], open: [], today: [], done: [], creates: true },
    { id: 'carla', name: 'invitada', projects: ['p-web'], open: WEB, today: ['hoy-web'], done: ['hecha-web'] },
  ];

  for (const role of roles) {
    test(`acceso: ${role.name}, en listas, contadores y búsqueda`, async () => {
      const app = await openApp({ data: roleData(), userId: role.id });
      const listed = () => app.$$('#list .task').map(row => row.dataset.task).sort();
      const count = key => Number(app.$(`[data-focus="nav-${key}"] .count`)?.textContent || 0);

      equal(app.$$('#projects a').map(a => a.getAttribute('href').slice(1)), role.projects, 'proyectos');
      equal([count('todas'), count('hoy')], [role.open.length, role.today.length], 'contadores');
      for (const key of role.projects) equal(count(key), key === 'p-web' ? WEB.length : PRIVATE.length, key);
      equal(listed(), [...role.open].sort(), 'todas');
      equal(app.visible('#quick-add'), !!role.creates, 'formulario rápido');
      if (role.creates) {
        equal(app.$$('#quick-add [name=projectId] option').map(o => o.value).filter(Boolean).map(id => `p-${id}`), role.projects, 'selector');
      }
      equal([app.visible('#new-project'), app.visible('#backup')], [!!role.manages, !!role.manages], 'gestión');

      await app.go('hoy');
      equal(listed(), [...role.today].sort(), 'hoy');
      await app.go('completadas');
      equal(listed(), [...role.done].sort(), 'completadas');
      app.fill('#search', 'tarea');
      equal(listed(), [...role.open, ...role.done].sort(), 'búsqueda');
      app.fill('#search', 'privado');
      equal(listed(), role.manages ? ['hecha-privado', 'hoy-privado', 'secreta'] : [], 'búsqueda por proyecto');
    });

    test(`acceso: ${role.name}, con enlaces directos`, async () => {
      const app = await openApp({ data: roleData(), userId: role.id });
      for (const [project, task] of [['web', 'libre'], ['privado', 'secreta']]) {
        const allowed = role.projects.includes(`p-${project}`);
        await app.go(`p-${project}`);
        equal(app.text('#title'), allowed ? (project === 'web' ? 'Web' : 'Privado') : 'Hoy', project);
        equal(app.visible('.access-people'), allowed, 'personas con acceso');
        equal(app.visible('#edit-project'), allowed && !!role.manages, 'editar proyecto');
        equal(app.visible('.access-readonly'), allowed && !role.creates, 'solo lectura');
        if (allowed) equal(app.find(`[data-focus="check-${task}"]`).disabled, !role.edits, 'completar');

        await app.go(`t-${task}`);
        equal([app.visible('#task-form'), app.visible('#task-missing')], [allowed, !allowed], task);
        if (allowed) equal(app.find('#task-form [name=title]').matches(':disabled'), !role.edits, 'editar tarea');
        else assert(!app.document.title.includes('Tarea secreta') && !app.document.title.includes('Tarea libre'), 'el título no la delata');
      }
    });
  }

  test('acceso: al perderlo con el proyecto abierto se vuelve a «Hoy»', async () => {
    const app = await openApp({ data: fixture(), userId: 'ana', hash: 'p-privado' });
    await app.get("setCurrentUser('bruno')");
    equal(app.text('#title'), 'Hoy');
    assert(!app.visible('.access-people'));
    assert(!app.document.body.textContent.includes('Privado'));
  });
}
