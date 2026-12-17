'use strict';

/* Adjuntos */
{
  const rows = app => app.$$('.attachments-item');
  const names = app => app.$$('.attachments-name').map(el => el.textContent);
  const rowOf = (app, name) => rows(app).find(row => row.textContent.includes(name));
  const backupPart = "extensions.backupParts.find(p => p.key === 'files')";

  /** Espera a que se haya leído el contenido de todas las filas. */
  const loaded = (app, count) => app.until(() => rows(app).length === count
    && rows(app).every(row => row.querySelector('[download], .attachments-missing')), `${count} adjuntos cargados`);

  function transferOf(app, files) {
    const transfer = new app.window.DataTransfer();
    for (const [name, type, content] of files) transfer.items.add(new app.window.File([content], name, { type }));
    return transfer;
  }
  function choose(app, ...files) {
    const input = app.$('.attachments-zone input[type=file]');
    input.files = transferOf(app, files).files;
    input.dispatchEvent(new app.window.Event('change', { bubbles: true }));
  }
  function drag(app, type, target, ...files) {
    const event = new app.window.DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transferOf(app, files) });
    target.dispatchEvent(event);
    return event;
  }
  async function pngBytes() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 8;
    canvas.getContext('2d').fillRect(0, 0, 8, 8);
    const blob = await new Promise(resolve => canvas.toBlob(resolve));
    return new Uint8Array(await blob.arrayBuffer());
  }
  /** Guarda un archivo con la fecha indicada, como si se hubiera subido entonces. */
  const storeFile = (app, id, orphanedAt) => app.get(`fileStore.run('readwrite', files =>
    files.put({ id: '${id}', blob: new Blob(['x']), orphanedAt: ${orphanedAt} }))`);
  const storedIds = async app => (await app.get('fileStore.list()')).map(file => file.id).sort();

  test('adjuntos: se suben varios, se ven en la lista y siguen al recargar', async () => {
    const app = await openApp({ data: fixture(), userId: 'bruno', hash: 't-libre' });
    choose(app, ['foto.png', 'image/png', await pngBytes()], ['notas.txt', 'text/plain', 'x'.repeat(2048)]);
    assert(app.text('.attachments-progress').includes('2 archivos'), 'indica que se está subiendo');
    await loaded(app, 2);
    await app.until(() => !app.$('.attachments-progress'));
    equal(names(app), ['foto.png', 'notas.txt']);
    equal(app.stored().attachments.map(a => a.uploadedBy), ['bruno', 'bruno']);

    await app.reload();
    await loaded(app, 2);
    const details = rowOf(app, 'notas.txt').textContent;
    for (const text of ['2 KB', 'Bruno Gil', 'Hoy']) assert(details.includes(text), text);
    const image = rowOf(app, 'foto.png').querySelector('img');
    await app.until(() => image.naturalWidth === 8);
    const download = rowOf(app, 'notas.txt').querySelector('[download]');
    equal(download.download, 'notas.txt');
    equal(await (await app.window.fetch(download.href)).text(), 'x'.repeat(2048));

    await app.go('p-web');
    equal(app.text('[data-task="libre"] .attachments-label'), '2 adjuntos');
    assert(!app.$('[data-task="de-bruno"] .attachments-count'), 'sin adjuntos no hay contador');
  });

  test('adjuntos: se arrastran a la zona, y fuera de ella no se abre el archivo', async () => {
    const app = await openApp({ data: fixture(), hash: 't-libre' });
    const file = ['plano.pdf', 'application/pdf', '%PDF-1.4'];
    drag(app, 'dragover', app.find('.attachments-zone'), file);
    assert(app.$('.attachments-over'), 'se resalta');
    assert(drag(app, 'drop', app.find('.attachments-zone'), file).defaultPrevented);
    await loaded(app, 1);
    assert(!app.$('.attachments-over'));
    assert(drag(app, 'drop', app.find('#task-info'), file).defaultPrevented);
    await wait(50);
    equal(names(app), ['plano.pdf']);
  });

  test('adjuntos: si uno falla los demás se suben y se dice cuál ha fallado', async () => {
    const app = await openApp({ data: fixture(), hash: 't-libre' });
    app.get(`{
      const put = fileStore.put;
      fileStore.put = function (id, file) { return file.name === 'roto.txt' ? Promise.reject(new Error()) : put.call(this, id, file); };
    }`);
    choose(app, ['enorme.bin', '', new Uint8Array(25 * 1024 * 1024 + 1)], ['bien.txt', 'text/plain', 'a'], ['roto.txt', 'text/plain', 'a']);
    await app.until(() => app.visible('.attachments-failures') && !app.$('.attachments-progress'));
    await loaded(app, 1);
    equal(names(app), ['bien.txt']);
    for (const name of ['enorme.bin', 'roto.txt']) {
      assert(app.text('.attachments-failures').includes(name), name);
      assert(app.text('#toast').includes(name), `aviso: ${name}`);
    }
    app.click('[data-focus="attachments-dismiss"]');
    assert(!app.$('.attachments-failures'));
  });

  test('adjuntos: eliminar y deshacer', async () => {
    const app = await openApp({ data: fixture(), hash: 't-libre' });
    choose(app, ['a.txt', 'text/plain', 'a']);
    await loaded(app, 1);
    app.find('[data-focus^="attachment-delete-"]').focus();
    app.click('[data-focus^="attachment-delete-"]');
    await app.until(() => app.visible('#toast button'));
    equal([rows(app).length, app.stored().attachments.length], [0, 0]);
    await app.until(() => app.document.activeElement.dataset.focus === 'attachments-add', 'no se pierde el foco');
    app.click('#toast button');
    await loaded(app, 1);
    assert(app.visible('[download]'));
  });

  test('adjuntos: solo se abren los tipos seguros', async () => {
    const types = {
      'a.png': 'image/png', 'b.pdf': 'application/pdf', 'c.svg': 'image/svg+xml', 'd.html': 'text/html',
      'e.png': 'image/png, text/html', 'f.png': 'IMAGE/PNG',
    };
    const data = fixture();
    data.attachments = Object.entries(types).map(([name, type]) => ({ id: name, taskId: 'libre', uploadedBy: 'ana', name, type, size: 1, createdAt: 1 }));
    const app = await openApp({ data });
    for (const id of Object.keys(types)) await app.get(`fileStore.put('${id}', new Blob(['<script>1</script>'], { type: 'text/html' }))`);
    await app.go('t-libre');
    await loaded(app, 6);
    for (const [name, type] of Object.entries(types)) {
      const row = rowOf(app, name);
      const openable = ['a.png', 'b.pdf'].includes(name);
      equal(!!row.querySelector('[target=_blank]'), openable, name);
      for (const link of row.querySelectorAll('a')) {
        const blob = await (await app.window.fetch(link.href)).blob();
        equal(blob.type, openable ? type : 'application/octet-stream', name);
      }
    }
    await app.until(() => !app.$('.attachments-item img'), 'una imagen dañada se cambia por el icono');
  });

  test('adjuntos: las miniaturas no se recargan al repintar y se liberan al salir', async () => {
    const app = await openApp({ data: fixture(), hash: 't-libre' });
    choose(app, ['foto.png', 'image/png', await pngBytes()]);
    await loaded(app, 1);
    await app.until(() => !app.$('.attachments-progress'));
    const url = app.find('.attachments-item img').src;
    app.get(`{
      window.reads = 0;
      const get = fileStore.get;
      fileStore.get = function (id) { window.reads++; return get.call(this, id); };
    }`);
    app.find('[data-focus^="attachment-download-"]').focus();
    await app.get("addComment('libre', 'hola')");
    equal([app.find('.attachments-item img').src, app.window.reads], [url, 0]);
    assert(app.document.activeElement.dataset.focus.startsWith('attachment-download-'), 'conserva el foco');
    await app.go('todas');
    await rejects(app.window.fetch(url));
    await app.go('t-libre');
    await loaded(app, 1);
    assert(app.visible('.attachments-item img'));
  });

  test('adjuntos: avisa si el contenido no está en este navegador', async () => {
    const data = fixture();
    data.attachments = [{ id: 'perdido', taskId: 'libre', uploadedBy: 'nadie', name: 'perdido.png', type: 'image/png', size: 5, createdAt: 1 }];
    const app = await openApp({ data, hash: 't-libre' });
    await loaded(app, 1);
    assert(app.text('.attachments-missing').includes('no está en este navegador'));
    equal(app.$$('.attachments-item a').length, 0);
    assert(app.visible('[data-focus="attachment-delete-perdido"]'), 'se puede eliminar');
  });

  test('adjuntos: la invitada los descarga pero no los cambia', async () => {
    const app = await openApp({ data: fixture(), userId: 'ana', hash: 't-libre' });
    choose(app, ['foto.png', 'image/png', await pngBytes()]);
    await loaded(app, 1);
    await app.until(() => !app.$('.attachments-progress'));
    await app.get("setCurrentUser('carla')");
    assert(app.visible('.attachments-actions [target=_blank]') && app.visible('[download]'));
    equal(app.$$('.attachments button, .attachments input').length, 0);
    await app.go('t-de-bruno');
    assert(!app.$('[data-section="attachments"]'), 'sin adjuntos no hay sección');
  });

  test('adjuntos: la copia incluye el contenido y lo recupera', async () => {
    const app = await openApp({ data: fixture(), userId: 'bruno', hash: 't-libre' });
    const bytes = new Uint8Array(3 * 1024 * 1024).map((_, i) => i * 7);
    choose(app, ['datos.bin', '', bytes], ['vacio.txt', 'text/plain', '']);
    await loaded(app, 2);
    await app.until(() => !app.$('.attachments-progress'));
    const before = app.stored().attachments;
    await app.get("setCurrentUser('ana')");
    app.window.backup = JSON.parse(JSON.stringify(await app.get('buildBackup()')));
    for (const { id } of before) await app.get(`fileStore.delete('${id}')`);
    await app.get("deleteTask('libre')");
    await app.get('restoreBackup(backup, normalize(backup))');
    equal(app.stored().attachments, before, 'conserva id y autoría');
    await loaded(app, 2);
    assert(!app.$('.attachments-missing'));
    const restored = new Uint8Array(await (await app.get(`fileStore.get('${before[0].id}')`)).arrayBuffer());
    assert(restored.length === bytes.length && restored.every((b, i) => b === bytes[i]), 'el contenido es idéntico');
  });

  test('adjuntos: un archivo ilegible no impide exportar, y se avisa', async () => {
    const data = fixture();
    data.attachments = ['bien', 'ilegible', 'perdido'].map(id => ({ id, taskId: 'libre', name: id, type: '', size: 4, createdAt: 1 }));
    const app = await openApp({ data });
    await app.get("fileStore.put('bien', new Blob(['hola'], { type: 'image/png, text/html' }))");
    app.get(`{
      const get = fileStore.get;
      fileStore.get = function (id) { return id === 'ilegible' ? Promise.reject(new Error()) : get.call(this, id); };
    }`);
    equal((await app.get('buildBackup()')).files, { bien: 'aG9sYQ==' });
    assert(app.text('#toast').includes('2 adjuntos'));
    await app.go('t-libre');
    await loaded(app, 3);
    assert(rowOf(app, 'ilegible').textContent.includes('No se ha podido leer'));
    assert(rowOf(app, 'perdido').textContent.includes('no está en este navegador'));
  });

  test('adjuntos: una copia sin archivos o mal formada no rompe la importación', async () => {
    const app = await openApp({ data: fixture() });
    const data = fixture();
    data.attachments = ['bueno', 'numero', 'roto', 'toString'].map(id => ({ id, taskId: 'libre', name: id, type: '', size: 4, createdAt: 1 }));
    app.window.data = data;
    for (const value of ['undefined', 'null', '"texto"', '[]', '7']) await app.get(`${backupPart}.restore(${value}, data)`);
    equal(await storedIds(app), []);
    await app.get(`${backupPart}.restore({ bueno: 'aG9sYQ==', numero: 7, roto: '%%%', ajeno: 'aG9sYQ==' }, data)`);
    equal(await storedIds(app), ['bueno']);
    equal(await (await app.get("fileStore.get('bueno')")).text(), 'hola');
    await app.get(`${backupPart}.restore({ bueno: 'b3Rybw==' }, data)`);
    equal(await (await app.get("fileStore.get('bueno')")).text(), 'hola', 'no pisa lo que ya está');
    await app.get("fileStore.put('bueno', new Blob(['dañado y con otro tamaño']))");
    await app.get(`${backupPart}.restore({ bueno: 'aG9sYQ==' }, data)`);
    equal(await (await app.get("fileStore.get('bueno')")).text(), 'hola', 'sí repara lo dañado');
  });

  test('adjuntos: al arrancar se limpia lo que ya no se usa', async () => {
    const data = fixture();
    data.attachments = [{ id: 'usado', taskId: 'libre', name: 'usado', type: '', size: 1, createdAt: 1 }];
    const app = await openApp({ data });
    await storeFile(app, 'usado', 1);
    await storeFile(app, 'viejo', 1);
    await storeFile(app, 'reciente', 0);
    localStorage.setItem('todo-app-prueba-dañado', '{roto');
    await app.reload();
    await app.get("extensions.startup.find(s => s.key === 'attachments').run()");
    equal(await storedIds(app), ['reciente', 'usado', 'viejo'], 'con datos dañados no se toca nada');
    localStorage.removeItem('todo-app-prueba-dañado');
    await app.reload();
    await app.until(async () => (await storedIds(app)).length === 2);
    equal(await storedIds(app), ['reciente', 'usado'], 'lo recién abandonado se conserva un día');
    await app.until(async () => {
      const files = await app.get('fileStore.list()');
      return files.find(f => f.id === 'reciente').orphanedAt > 0 && files.find(f => f.id === 'usado').orphanedAt === 0;
    }, 'se marca el abandonado y se desmarca el que está en uso');
  });
}
