'use strict';

/* Datos, permisos y acciones. Se evalúan dentro de la app: app.get('...'). */

const oldData = {
  projects: [{ id: 'p1', name: 'Casa', color: '#3f8f3f' }],
  tasks: [
    { id: 't1', title: 'Pintar', notes: 'Blanco', projectId: 'p1', due: '2020-01-01', priority: 3, createdAt: 5, doneAt: 0 },
    { id: 't2', title: 'Hecha', projectId: '', due: '', priority: 0, createdAt: 6, doneAt: 7 },
  ],
  groupBy: 'priority',
};

test('datos: migra los de la versión anterior sin perder nada', async () => {
  const app = await openApp({ data: oldData });
  const saved = app.stored();
  equal(saved.version, 2);
  const [admin] = saved.users;
  equal([saved.users.length, admin.role], [1, 'admin']);
  equal(saved.projects[0].memberIds, [admin.id]);
  equal(saved.tasks[0], { ...oldData.tasks[0], assigneeId: '', createdBy: admin.id });
  equal(saved.tasks[1].doneAt, 7);
  equal(app.get('session.groupBy'), 'priority', 'conserva la agrupación');
  equal(JSON.parse(localStorage.getItem('todo-app-prueba-respaldo-v1')), oldData, 'guarda el original');
  await app.reload();
  equal(app.stored(), saved, 'recargar no cambia nada');
});

test('datos: los dañados se apartan y la app empieza de cero', async () => {
  const app = await openApp({ data: '{roto' });
  equal(localStorage.getItem('todo-app-prueba-dañado'), '{roto');
  equal(app.get('state.projects.length'), 2);
});

test('datos: no toca los de una versión más nueva', async () => {
  const data = { ...fixture(), version: 99 };
  const app = await openApp({ data });
  equal(app.stored(), data);
  assert(app.document.body.textContent.includes('versión más nueva'));
});

test('datos: normalize descarta referencias rotas y valores no válidos', async () => {
  const app = await openApp();
  const data = fixture();
  data.users.push({ id: 'x', name: 'Rol raro', role: 'toString' });
  data.projects[0].memberIds.push('nadie');
  data.projects[0].color = 'constructor';
  data.tasks[0].assigneeId = 'nadie';
  data.tasks[0].due = '2026-99-99';
  data.tasks.push({ ...data.tasks[1] });
  data.comments = [{ id: 'c1', taskId: 'libre', authorId: 'nadie', text: 'hola' }, { id: 'c2', taskId: 'nada', text: 'x' }];
  app.window.input = data;
  const result = app.get('normalize(input)');
  equal(result.users.at(-1).role, 'guest');
  equal(result.projects[0].memberIds, ['ana', 'bruno', 'carla']);
  equal(result.projects[0].color, '#d6453d');
  equal([result.tasks[0].assigneeId, result.tasks[0].due, result.tasks.length], ['', '', 4]);
  equal(result.comments.map(c => [c.id, c.authorId]), [['c1', '']]);
});

test('permisos: cada rol ve y hace lo que le toca', async () => {
  const app = await openApp({ data: fixture() });
  const as = id => app.get(`setCurrentUser('${id}')`);
  const seen = () => app.get('visibleTasks().map(t => t.id)');
  const edit = id => app.get(`can('task.edit', byId('tasks', '${id}'))`);

  await as('ana');
  equal(seen().length, 4);
  await as('bruno');
  equal(seen(), ['libre', 'de-bruno']);
  equal([edit('libre'), edit('secreta'), app.get("can('projects.manage')")], [true, false, false]);
  await as('carla');
  equal(seen(), ['libre', 'de-bruno']);
  equal([edit('libre'), app.get("can('comment.create', byId('tasks', 'libre'))"), app.get("can('task.create', '')")], [false, true, false]);
  await as('diego');
  equal(seen(), []);
  equal(app.get("assignableUsers('web').map(u => u.id)"), ['ana', 'bruno']);
  equal(app.get("assignableUsers('').map(u => u.id)"), ['ana', 'bruno', 'diego']);
});

test('acciones: rechazan lo que no está permitido', async () => {
  const app = await openApp({ data: fixture(), userId: 'carla' });
  await rejects(app.get("updateTask('libre', { title: 'x' })"), /permiso/);
  await rejects(app.get("addSubtask('libre', { title: 'x' })"), /permiso/);
  await rejects(app.get("createTask({ title: 'x', projectId: 'web' })"), /permiso/);
  await rejects(app.get("addComment('secreta', 'x')"), /permiso/);
  await app.get("addComment('libre', ' Hola ')");
  equal(app.get('state.comments[0].text'), 'Hola');
  await app.get("setCurrentUser('bruno')");
  await rejects(app.get('updateComment(state.comments[0].id, "x")'), /permiso/);
  await rejects(app.get('deleteComment(state.comments[0].id)'), /permiso/);
  await rejects(app.get("assignTask('libre', 'carla')"), /no puede tener tareas/);
  await rejects(app.get("updateTask('libre', { projectId: '' })"), /dejarías de ver/);
  await rejects(app.get("createUser({ name: 'x' })"), /permiso/);
  equal(app.get('state.tasks.map(t => t.title)'), fixture().tasks.map(t => t.title));
});

test('acciones: quien pierde el acceso deja de ser responsable', async () => {
  const app = await openApp({ data: fixture(), userId: 'ana' });
  const assignee = () => app.get("byId('tasks', 'de-bruno').assigneeId");
  await app.get("updateProject('web', { memberIds: ['ana', 'carla'] })");
  equal(assignee(), '');
  await app.get("updateProject('web', { memberIds: ['ana', 'bruno'] })");
  await app.get("assignTask('de-bruno', 'bruno')");
  await app.get("updateTask('de-bruno', { projectId: 'privado' })");
  equal(assignee(), '', 'al mover la tarea');
  await app.get("assignTask('suelta', 'bruno')");
  await app.get("updateUser('bruno', { active: false })");
  equal(app.get("byId('tasks', 'suelta').assigneeId"), '', 'al desactivarlo');
});

test('acciones: siempre queda un administrador activo', async () => {
  const app = await openApp({ data: fixture(), userId: 'ana' });
  await rejects(app.get("updateUser('ana', { role: 'member' })"), /al menos un administrador/);
  await rejects(app.get("updateUser('ana', { active: false })"), /a ti mismo/);
});

test('acciones: borrar una tarea borra lo suyo, y deshacer lo recupera', async () => {
  const app = await openApp({ data: fixture(), userId: 'ana' });
  await app.get("addSubtask('libre', { title: 'Paso', due: '2026-01-02' })");
  await app.get("addComment('libre', 'Hola')");
  const id = await app.get("addAttachment('libre', new File(['contenido'], 'a.txt', { type: 'text/plain' }))");
  await app.get("deleteTask('libre')");
  const counts = () => app.get('[state.subtasks.length, state.comments.length, state.attachments.length]');
  equal(counts(), [0, 0, 0]);
  await until(() => app.visible('#toast button'));
  app.click('#toast button');
  equal(counts(), [1, 1, 1]);
  await app.reload();
  equal(counts(), [1, 1, 1]);
  equal(await (await app.get(`fileStore.get('${id}')`)).text(), 'contenido');
});

test('acciones: un fallo al guardar se avisa', async () => {
  const app = await openApp({ data: fixture() });
  app.get("repository.save = async () => { throw new Error('lleno'); }");
  await app.get("createTask({ title: 'x' })");
  assert(app.text('#toast').includes('No se ha podido guardar'));
});
