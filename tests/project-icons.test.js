'use strict';

/* Iconos de proyecto */
{
  const FORM = '#project-dialog form';
  const option = key => `${FORM} [name=icon][value="${key}"]`;
  const withIcon = icon => {
    const data = fixture();
    data.projects[0].icon = icon;
    return data;
  };
  const strokeOf = (app, selector) => app.window.getComputedStyle(app.find(selector)).stroke;

  test('iconos: se elige al crear un proyecto y persiste', async () => {
    const app = await openApp({ data: fixture() });
    app.click('#new-project');
    assert(app.find(option('')).checked, 'por defecto no hay icono');
    app.fill(`${FORM} [name=name]`, 'Reforma');
    app.click(option('home'));
    app.submit(FORM);
    await app.until(() => app.$('#title').textContent === 'Reforma');
    await app.reload();
    equal(app.stored().projects.at(-1).icon, 'home');
    assert(app.visible('#title .project-icon'));
    app.click('#edit-project');
    assert(app.find(option('home')).checked, 'al editar sale marcado');
  });

  test('iconos: se ve en la barra, las filas, los grupos y el título', async () => {
    const app = await openApp({ data: withIcon('code') });
    app.fill('#group', 'project');
    const group = '#list .group:has([data-task=libre]) .group-head';
    for (const selector of ['[data-focus="nav-p-web"]', '[data-task=libre] .proj', group]) {
      assert(app.visible(`${selector} .project-icon`), selector);
      assert(!app.$(`${selector} .dot`), `${selector} no repite el punto`);
    }
    await app.go('p-web');
    assert(app.visible('#title .project-icon'));
  });

  test('iconos: sin icono o con uno desconocido se ve el punto', async () => {
    for (const icon of ['', 'no-existe', 'constructor']) {
      const app = await openApp({ data: withIcon(icon), hash: 'p-web' });
      assert(app.visible('#title .dot') && app.visible('[data-focus="nav-p-web"] .dot'), icon);
      assert(!app.$('#title .project-icon'), icon);
      app.click('#edit-project');
      assert(app.find(`${FORM} .icon-picker-none input`).checked, icon);
      app.fill(`${FORM} [name=name]`, 'Otro');
      app.submit(FORM);
      await app.until(() => app.stored().projects[0].name === 'Otro');
      equal(app.stored().projects[0].icon, icon, 'cambiar el nombre no toca el icono');
    }
  });

  test('iconos: se puede quitar', async () => {
    const app = await openApp({ data: withIcon('code'), hash: 'p-web' });
    app.click('#edit-project');
    app.click(option(''));
    app.submit(FORM);
    await app.until(() => app.visible('#title .dot'));
    equal(app.stored().projects[0].icon, '');
  });

  test('iconos: cancelar no cambia nada', async () => {
    const app = await openApp({ data: withIcon('code'), hash: 'p-web' });
    app.click('#edit-project');
    app.click(option('music'));
    app.click('#project-dialog [data-close]');
    equal(app.get("byId('projects', 'web').icon"), 'code');
    app.click('#edit-project');
    assert(app.find(option('code')).checked);
  });

  test('iconos: la vista previa sigue al color del diálogo', async () => {
    const app = await openApp({ data: withIcon('code'), hash: 'p-web' });
    app.click('#edit-project');
    const preview = `${option('code')} + .project-icon`;
    equal(strokeOf(app, preview), strokeOf(app, '#title .project-icon'));
    const before = strokeOf(app, preview);
    app.click(`${FORM} [name=color][value="#d6453d"]`);
    assert(strokeOf(app, preview) !== before, 'cambia al elegir otro color');
    app.submit(FORM);
    await app.until(() => app.stored().projects[0].color === '#d6453d');
    equal(strokeOf(app, '#title .project-icon'), strokeOf(app, '[data-focus="nav-p-web"] .project-icon'));
    app.click('#edit-project');
    equal(strokeOf(app, preview), strokeOf(app, '#title .project-icon'), 'al volver a abrir');
  });

  test('iconos: cada opción tiene un nombre distinto y una clave que el esquema conserva', async () => {
    const app = await openApp({ data: fixture() });
    app.click('#new-project');
    const radios = app.$$(`${FORM} [name=icon]`);
    equal(radios.length, 25);
    const names = radios.map(r => r.getAttribute('aria-label') || r.labels[0].textContent);
    assert(names.every(Boolean));
    equal(new Set(names).size, radios.length);
    for (const { value } of radios) {
      app.window.sample = withIcon(value);
      equal(app.get('normalize(sample).projects[0].icon'), value);
    }
  });
}
