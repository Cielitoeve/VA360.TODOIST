'use strict';

/* Subtareas */
{
  const DAY = 24 * 60 * 60 * 1000;
  const isoDay = offset => {
    const date = new Date(Date.now() + offset * DAY);
    return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  };
  const withSubtasks = () => ({
    ...fixture(),
    subtasks: [
      { id: 's1', taskId: 'libre', title: 'Primera', due: isoDay(-3), createdAt: 1, doneAt: 0 },
      { id: 's2', taskId: 'libre', title: 'Segunda', due: isoDay(0), createdAt: 2, doneAt: 5 },
      { id: 's3', taskId: 'libre', title: 'Tercera', due: isoDay(0), createdAt: 3, doneAt: 0 },
    ],
  });
  const openTaskPage = (options = {}) => openApp({ data: withSubtasks(), hash: 't-libre', ...options });

  const section = '[data-section="subtasks"]';
  const newTitle = '[data-focus="subtask-title-new-libre"]';
  const newDue = '[data-focus="subtask-due-new-libre"]';
  const on = (control, id) => `[data-focus="subtask-${control}-${id}"]`;
  const titles = app => app.$$('.subtask-title').map(el => el.textContent);
  const focused = app => app.document.activeElement.dataset.focus;
  const press = (app, selector, key) =>
    app.find(selector).dispatchEvent(new app.window.KeyboardEvent('keydown', { key, bubbles: true }));

  test('subtareas: se añaden varias seguidas y persisten', async () => {
    const app = await openTaskPage({ data: fixture() });
    assert(!app.visible('.subtask-progress'), 'sin subtareas no hay progreso');
    app.fill(newTitle, 'Comprar pintura');
    app.fill(newDue, '2030-05-06');
    app.click(on('add', 'libre'));
    await app.until(() => titles(app).length === 1 && focused(app) === 'subtask-title-new-libre');
    equal([app.find(newTitle).value, app.find(newDue).value], ['', '']);
    app.fill(newTitle, 'Pintar');
    app.submit(`${section} > div > form`);
    await app.until(() => titles(app).length === 2 && focused(app) === 'subtask-title-new-libre');
    await app.reload();
    equal(titles(app), ['Comprar pintura', 'Pintar']);
    equal(app.stored().subtasks.map(s => s.due), ['2030-05-06', '']);
  });

  test('subtareas: si se rechaza, no se pierde lo escrito', async () => {
    const app = await openTaskPage();
    app.fill(newTitle, '   ');
    app.fill(newDue, '2030-05-06');
    app.click(on('add', 'libre'));
    await app.until(() => app.visible('#toast'));
    equal([app.find(newTitle).value, app.find(newDue).value], ['   ', '2030-05-06']);
    equal(app.stored().subtasks.length, 3);
  });

  test('subtareas: completar actualiza el progreso y no toca la tarea', async () => {
    const app = await openTaskPage();
    equal(app.text('.subtask-progress'), '1 de 3');
    app.find(on('check', 's1')).focus();
    app.click(on('check', 's1'));
    await app.until(() => app.text('.subtask-progress') === '2 de 3');
    equal(focused(app), 'subtask-check-s1');
    const bar = app.find('[role=progressbar]');
    equal(['aria-valuenow', 'aria-valuemax', 'aria-valuetext'].map(a => bar.getAttribute(a)), ['2', '3', '2 de 3']);
    await app.reload();
    assert(app.find(on('check', 's1')).checked);
    equal(app.stored().tasks[0].doneAt, 0);
    app.click(on('check', 's1'));
    await app.until(() => app.text('.subtask-progress') === '1 de 3');
  });

  test('subtareas: resalta las fechas atrasadas y de hoy, salvo si están completadas', async () => {
    const app = await openTaskPage();
    equal(app.$$('.subtask-due').map(el => el.className.trim()), ['subtask-due late', 'subtask-due', 'subtask-due today']);
  });

  test('subtareas: se editan en su sitio y persisten', async () => {
    const app = await openTaskPage();
    app.click(on('edit', 's1'));
    equal(focused(app), 'subtask-title-s1');
    app.fill(on('title', 's1'), 'Primera bis');
    app.fill(on('due', 's1'), '');
    app.submit('[data-subtask="s1"] form');
    await app.until(() => titles(app)[0] === 'Primera bis');
    equal(focused(app), 'subtask-edit-s1');
    await app.reload();
    equal([titles(app)[0], app.stored().subtasks[0].due], ['Primera bis', '']);
  });

  test('subtareas: cancelar y Escape descartan la edición', async () => {
    const app = await openTaskPage();
    app.click(on('edit', 's1'));
    app.fill(on('title', 's1'), 'Otra cosa');
    press(app, on('title', 's1'), 'Escape');
    equal([titles(app)[0], focused(app)], ['Primera', 'subtask-edit-s1']);
    app.click(on('edit', 's1'));
    equal(app.find(on('title', 's1')).value, 'Primera');
    app.fill(on('title', 's1'), 'Otra cosa');
    app.click(on('cancel', 's1'));
    equal(titles(app)[0], 'Primera');
    equal(app.stored().subtasks[0].title, 'Primera');
  });

  test('subtareas: no se guarda un título vacío', async () => {
    const app = await openTaskPage();
    app.click(on('edit', 's1'));
    app.fill(on('title', 's1'), '  ');
    app.click(on('save', 's1'));
    await app.until(() => app.visible('#toast'));
    assert(app.visible(on('title', 's1')), 'sigue en edición');
    equal(app.stored().subtasks[0].title, 'Primera');
  });

  test('subtareas: repintar conserva las ediciones abiertas y lo escrito', async () => {
    const app = await openTaskPage();
    app.fill(newTitle, 'Sin añadir');
    app.click(on('edit', 's1'));
    app.fill(on('title', 's1'), 'A medias');
    app.click(on('edit', 's3'));
    app.fill(on('due', 's3'), '2031-01-02');
    app.click(on('check', 's2'));
    await app.until(() => app.text('.subtask-progress') === '0 de 3');
    equal([newTitle, on('title', 's1'), on('due', 's3')].map(s => app.find(s).value), ['Sin añadir', 'A medias', '2031-01-02']);
  });

  test('subtareas: al salir de la tarea se cierra la edición, salvo si se cancela la salida', async () => {
    const app = await openTaskPage();
    app.fill('#task-form [name=title]', 'Cambio');
    app.click(on('edit', 's1'));
    app.fill(on('title', 's1'), 'A medias');
    app.confirmAnswer = false;
    await app.go('todas');
    equal(app.window.location.hash, '#t-libre');
    equal(app.find(on('title', 's1')).value, 'A medias');
    app.confirmAnswer = true;
    await app.go('todas');
    await app.go('t-libre');
    equal(titles(app), ['Primera', 'Segunda', 'Tercera']);
  });

  test('subtareas: eliminar mueve el foco y se puede deshacer', async () => {
    const app = await openTaskPage();
    app.click(on('remove', 's3'));
    await app.until(() => titles(app).length === 2 && focused(app) === 'subtask-edit-s2');
    equal(app.stored().subtasks.length, 2);
    app.click('#toast button');
    equal(titles(app), ['Primera', 'Segunda', 'Tercera']);
    await app.reload();
    equal(titles(app).length, 3);
  });

  test('subtareas: la tarea se completa aunque queden pendientes', async () => {
    const app = await openTaskPage();
    app.click('[data-focus="task-toggle"]');
    await app.until(() => app.stored().tasks[0].doneAt);
    equal(app.stored().subtasks.map(s => !!s.doneAt), [false, true, false]);
  });

  test('subtareas: la lista muestra el progreso solo si hay subtareas', async () => {
    const app = await openTaskPage({ hash: 'todas' });
    equal(app.$$('.subtask-count').length, 1);
    equal(app.text('[data-task="libre"] .subtask-count'), '1/3');
    equal(app.find('.subtask-count').getAttribute('aria-label'), '1 de 3 subtareas completadas');
  });

  test('subtareas: quien no edita las ve sin controles', async () => {
    const app = await openTaskPage({ userId: 'carla' });
    equal(titles(app).length, 3);
    equal(app.$$(`${section} :is(input, button, form)`).length, 0);
    equal(app.$$('.subtask-mark').map(el => el.getAttribute('aria-label')), ['Pendiente', 'Completada', 'Pendiente']);
    await app.go('t-de-bruno');
    assert(!app.visible(section), 'sin subtareas no aparece la sección');
  });
}
