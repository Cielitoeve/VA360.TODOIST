'use strict';

/* Comentarios */
{
  const NEW_FIELD = '.comments-new textarea';
  const comment = (id, values) => ({ id, taskId: 'libre', authorId: 'bruno', text: id, createdAt: 1000, editedAt: 0, ...values });
  const withComments = (...comments) => ({ ...fixture(), comments });
  const item = id => `[data-comment="${id}"]`;
  const button = (action, id) => `[data-focus="comment-${action}-${id}"]`;
  const focused = app => app.document.activeElement.dataset.focus;
  function press(app, selector, key, options = {}) {
    const event = new app.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
    app.find(selector).dispatchEvent(event);
    return event;
  }

  test('comentarios: se publica con Ctrl+Intro, conserva los saltos de línea y persiste', async () => {
    const app = await openApp({ data: fixture(), userId: 'bruno', hash: 't-libre' });
    assert(app.text('[data-section="comments"]').includes('Aún no hay comentarios.'));
    app.fill(NEW_FIELD, 'Primera línea\nSegunda <b>línea</b>');
    assert(!press(app, NEW_FIELD, 'Enter').defaultPrevented, 'Intro solo hace un salto de línea');
    equal(app.stored().comments.length, 0);
    press(app, NEW_FIELD, 'Enter', { ctrlKey: true });
    await app.until(() => app.stored().comments.length === 1);
    equal([app.find(NEW_FIELD).value, focused(app)], ['', 'comment-new-libre-bruno']);
    await app.reload();
    const { authorId, text } = app.stored().comments[0];
    equal([authorId, text], ['bruno', 'Primera línea\nSegunda <b>línea</b>']);
    equal(app.find('.comments-text').innerText, text);
    equal(app.text('.comments-head strong'), 'Bruno Gil');
    assert(app.text('.comments-head time').startsWith('Hoy, '));
    assert(!app.visible('.comments-edited'));
  });

  test('comentarios: se publica con el botón y van del más antiguo al más nuevo', async () => {
    const app = await openApp({ data: withComments(comment('c1')), hash: 't-libre' });
    app.fill(NEW_FIELD, 'Después');
    app.click('.comments-new [type=submit]');
    await app.until(() => app.stored().comments.length === 2);
    equal(app.$$('.comments-text').map(el => el.textContent), ['c1', 'Después']);
  });

  test('comentarios: uno en blanco se rechaza sin perder lo escrito', async () => {
    const app = await openApp({ data: fixture(), hash: 't-libre' });
    app.fill(NEW_FIELD, ' \n ');
    app.click('.comments-new [type=submit]');
    await app.until(() => app.visible('#toast'));
    await app.until(() => app.find(NEW_FIELD).value === ' \n ');
    equal(app.stored().comments.length, 0);
  });

  test('comentarios: se edita en su sitio', async () => {
    const app = await openApp({ data: withComments(comment('c1')), userId: 'bruno', hash: 't-libre' });
    app.click(button('edit', 'c1'));
    const field = `${item('c1')} textarea`;
    equal([app.find(field).value, focused(app)], ['c1', 'comment-text-c1']);
    app.fill(field, 'a medias');
    await app.get("toggleTask('de-bruno')");
    equal([app.find(field).value, focused(app)], ['a medias', 'comment-text-c1'], 'repintar no lo borra');
    press(app, field, 'Escape');
    equal([app.text(`${item('c1')} .comments-text`), focused(app)], ['c1', 'comment-edit-c1']);

    app.click(button('edit', 'c1'));
    equal(app.find(field).value, 'c1', 'cancelar descarta el borrador');
    app.click(`${item('c1')} [type=submit]`);
    assert(!app.visible(field));
    equal(app.stored().comments[0].editedAt, 0, 'sin cambios no se marca como editado');

    app.click(button('edit', 'c1'));
    app.fill(field, 'corregido');
    app.click(`${item('c1')} [type=submit]`);
    await app.until(() => app.stored().comments[0].text === 'corregido' && focused(app) === 'comment-edit-c1');
    await app.reload();
    equal(app.text(`${item('c1')} .comments-text`), 'corregido');
    equal(app.text(`${item('c1')} .comments-edited`), 'editado');
  });

  test('comentarios: si la edición se rechaza sigue abierta con lo escrito', async () => {
    const app = await openApp({ data: withComments(comment('c1')), userId: 'bruno', hash: 't-libre' });
    const field = `${item('c1')} textarea`;
    app.click(button('edit', 'c1'));
    app.fill(field, '   ');
    app.click(`${item('c1')} [type=submit]`);
    await app.until(() => app.visible('#toast'));
    app.get('render()');
    equal([app.find(field).value, app.stored().comments[0].text], ['   ', 'c1']);
  });

  test('comentarios: se elimina y se puede deshacer', async () => {
    const app = await openApp({ data: withComments(comment('c1'), comment('c2')), userId: 'bruno', hash: 't-libre' });
    app.click(button('delete', 'c1'));
    await app.until(() => app.visible('#toast button') && focused(app) === 'comment-c2');
    equal(app.stored().comments.map(c => c.id), ['c2']);
    app.click('#toast button');
    equal(app.$$('.comments-text').map(el => el.textContent), ['c1', 'c2']);
    app.click(button('delete', 'c2'));
    await app.until(() => focused(app) === 'comment-c1');
    app.click(button('delete', 'c1'));
    await app.until(() => focused(app) === 'comments' && app.stored().comments.length === 0);
  });

  test('comentarios: cada rol ve solo lo que puede hacer', async () => {
    const data = withComments(comment('de-ana', { authorId: 'ana' }), comment('de-carla', { authorId: 'carla' }));
    let app = await openApp({ data, userId: 'carla', hash: 't-libre' });
    assert(app.visible(NEW_FIELD), 'la invitada comenta');
    assert(app.visible(button('edit', 'de-carla')) && app.visible(button('delete', 'de-carla')));
    equal(app.$$(`${item('de-ana')} button`).length, 0);
    app = await openApp({ data, userId: 'ana', hash: 't-libre' });
    assert(app.visible(button('delete', 'de-carla')) && !app.visible(button('edit', 'de-carla')));
  });

  test('comentarios: autor desactivado y autor desconocido', async () => {
    const data = withComments(comment('c1'), comment('c2', { authorId: 'nadie' }));
    data.users[1].active = false;
    const app = await openApp({ data, hash: 't-libre' });
    equal(app.$$('.comments-head strong').map(el => el.textContent), ['Bruno Gil', 'Usuario desconocido']);
  });

  test('comentarios: el borrador no pasa a otra tarea ni a otra persona', async () => {
    const app = await openApp({ data: withComments(comment('c1')), userId: 'bruno', hash: 't-libre' });
    app.fill(NEW_FIELD, 'de Bruno');
    await app.get("toggleTask('de-bruno')");
    equal(app.find(NEW_FIELD).value, 'de Bruno', 'repintar no lo borra');
    await app.go('t-de-bruno');
    equal(app.find(NEW_FIELD).value, '');
    await app.go('t-libre');
    app.fill(NEW_FIELD, 'de Bruno');
    app.click(button('edit', 'c1'));
    await app.get("setCurrentUser('ana')");
    equal(app.find(NEW_FIELD).value, '');
    assert(!app.visible(`${item('c1')} textarea`), 'la edición tampoco');
  });

  test('comentarios: avisa al cerrar o al salir con algo a medias', async () => {
    const app = await openApp({ data: withComments(comment('c1')), userId: 'bruno', hash: 't-libre' });
    const closing = () => !app.window.dispatchEvent(new app.window.Event('beforeunload', { cancelable: true }));
    assert(!closing());
    app.fill(NEW_FIELD, 'nuevo');
    app.click(button('edit', 'c1'));
    app.fill(`${item('c1')} textarea`, 'a medias');
    assert(closing());
    app.confirmAnswer = false;
    await app.go('todas');
    equal([app.find(NEW_FIELD).value, app.find(`${item('c1')} textarea`).value], ['nuevo', 'a medias']);
    app.confirmAnswer = true;
    await app.go('todas');
    await app.go('t-libre');
    equal([app.find(NEW_FIELD).value, app.confirms.length], ['', 2]);
  });

  test('comentarios: una fecha imposible no rompe la pantalla', async () => {
    const app = await openApp({ data: withComments(comment('c1', { createdAt: 1e20 })), hash: 't-libre' });
    equal(app.text('.comments-text'), 'c1');
  });

  test('comentarios: contador en la lista', async () => {
    const app = await openApp({ data: withComments(comment('c1'), comment('c2'), comment('c3', { taskId: 'de-bruno' })) });
    equal(app.text('[data-task="libre"] .comments-count'), '2 comentarios');
    equal(app.text('[data-task="de-bruno"] .comments-count'), '1 comentario');
    assert(!app.visible('[data-task="suelta"] .comments-count'));
  });
}
