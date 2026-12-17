'use strict';

/*
 * Ejecutor mínimo. Cada test abre la aplicación real en un iframe con datos de prueba
 * (index.html?datos=prueba), que usan un almacenamiento distinto al de los datos reales.
 *
 *   test('subtareas: se completan', async () => {
 *     const app = await openApp({ data: fixture(), userId: 'bruno', hash: 't-libre' });
 *     app.click('[data-focus="..."]');
 *     await app.until(() => app.get('state').subtasks[0].doneAt);
 *   });
 */

const TEST_PREFIX = 'todo-app-prueba';
const TEST_TIMEOUT = 15000;
const tests = [];
const test = (name, run) => tests.push({ name, run });

function assert(condition, message = 'Se esperaba un valor verdadero') {
  if (!condition) throw new Error(message);
}
function equal(actual, expected, message = '') {
  // El orden de las claves de un objeto no importa.
  const sorted = (key, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1))) : v);
  const [a, b] = [actual, expected].map(v => JSON.stringify(v, sorted));
  if (a !== b) throw new Error(`${message ? message + ': ' : ''}se esperaba ${b} y se obtuvo ${a}`);
}
/** Comprueba que una acción (o una expresión evaluada en la app) se rechaza. */
async function rejects(promise, pattern = /./) {
  let error;
  try { await promise; } catch (e) { error = e; }
  assert(error, 'Se esperaba un error');
  assert(pattern.test(error.message), `Error inesperado: ${error.message}`);
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(condition, what = String(condition)) {
  const limit = Date.now() + 4000;
  while (Date.now() < limit) {
    const value = await condition();
    if (value) return value;
    await wait(20);
  }
  throw new Error(`No se ha cumplido: ${what}`);
}

/** Equipo de ejemplo. Ana administra; Bruno es miembro de «Web»; Carla es invitada en «Web»; Diego no está en ninguno. */
function fixture() {
  const user = (id, name, role) => ({ id, name, role, color: '#2f74d0', active: true, createdAt: 1 });
  const task = (id, values) => ({ id, title: id, notes: '', projectId: '', assigneeId: '', createdBy: 'ana', due: '', priority: 0, createdAt: 1, doneAt: 0, ...values });
  return {
    version: 2,
    users: [user('ana', 'Ana Ruiz', 'admin'), user('bruno', 'Bruno Gil', 'member'), user('carla', 'Carla Paz', 'guest'), user('diego', 'Diego Mar', 'member')],
    projects: [
      { id: 'web', name: 'Web', color: '#2f74d0', icon: '', memberIds: ['ana', 'bruno', 'carla'] },
      { id: 'privado', name: 'Privado', color: '#d6453d', icon: '', memberIds: ['ana'] },
    ],
    tasks: [
      task('libre', { title: 'Tarea libre', projectId: 'web' }),
      task('de-bruno', { title: 'Tarea de Bruno', projectId: 'web', assigneeId: 'bruno' }),
      task('secreta', { title: 'Tarea secreta', projectId: 'privado' }),
      task('suelta', { title: 'Tarea suelta' }),
    ],
    subtasks: [],
    comments: [],
    attachments: [],
  };
}

let frame;

async function resetStorage() {
  frame?.remove();
  for (const key of Object.keys(localStorage)) if (key.startsWith(TEST_PREFIX)) localStorage.removeItem(key);
  await new Promise(resolve => {
    const request = indexedDB.deleteDatabase(`${TEST_PREFIX}-files`);
    request.onsuccess = request.onerror = request.onblocked = resolve;
  });
}

/** Abre la app. `data` puede ser un objeto o el texto tal cual quedaría guardado; sin él, es el primer uso. */
async function openApp({ data, userId, hash = 'todas' } = {}) {
  await resetStorage();
  if (data) localStorage.setItem(TEST_PREFIX, typeof data === 'string' ? data : JSON.stringify(data));
  if (userId) localStorage.setItem(`${TEST_PREFIX}-session`, JSON.stringify({ userId }));
  frame = document.createElement('iframe');
  frame.width = 1200;
  frame.height = 900;
  const app = {
    errors: [],
    confirms: [],
    /** Lo que responde confirm(). */
    confirmAnswer: true,
    get window() { return frame.contentWindow; },
    get document() { return frame.contentDocument; },
    /** Evalúa una expresión dentro de la app: app.get('state.tasks.length'), app.get('createTask({...})'). */
    get: expression => frame.contentWindow.eval(expression),
    $: selector => frame.contentDocument.querySelector(selector),
    $$: selector => [...frame.contentDocument.querySelectorAll(selector)],
    /** Como $, pero falla con un mensaje claro si no existe o no se ve. */
    find(selector) {
      const el = app.$(selector);
      assert(el, `No existe ${selector}`);
      assert(el.getClientRects().length, `No se ve ${selector}`);
      return el;
    },
    visible: selector => !!app.$(selector)?.getClientRects().length,
    text: selector => app.find(selector).textContent.trim(),
    click: selector => app.find(selector).click(),
    /** Escribe o elige un valor y lanza los mismos eventos que el navegador. */
    fill(selector, value) {
      const el = app.find(selector);
      assert(!el.matches(':disabled'), `Está desactivado ${selector}`);
      el.focus();
      el.value = value;
      assert(el.value === value, `${selector} no admite «${value}»`);
      for (const type of ['input', 'change']) el.dispatchEvent(new app.window.Event(type, { bubbles: true }));
    },
    submit: selector => app.find(selector).requestSubmit(),
    until,
    async go(newHash) {
      app.window.location.hash = newHash;
      await wait(30);
    },
    async reload() {
      const loaded = new Promise(resolve => { frame.onload = resolve; });
      app.window.location.reload();
      await loaded;
      await ready(app);
    },
    stored: () => JSON.parse(localStorage.getItem(TEST_PREFIX)),
  };
  const loaded = new Promise(resolve => { frame.onload = resolve; });
  frame.src = `../index.html?datos=prueba#${hash}`;
  document.body.append(frame);
  await loaded;
  await ready(app);
  openApps.push(app);
  return app;
}

async function ready(app) {
  app.errors.push(...(app.window.loadErrors || []));
  app.window.addEventListener('error', event => app.errors.push(event.message));
  app.window.addEventListener('unhandledrejection', event => app.errors.push(String(event.reason)));
  app.window.confirm = message => { app.confirms.push(message); return app.confirmAnswer; };
  await until(() => app.document.documentElement.dataset.ready, 'la aplicación arranca');
}

let openApps = [];

async function runTests() {
  const only = (new URLSearchParams(location.search).get('solo') || '').toLowerCase();
  const results = [];
  for (const { name, run } of tests.filter(t => t.name.toLowerCase().includes(only))) {
    let error = '';
    openApps = [];
    try {
      await Promise.race([run(), wait(TEST_TIMEOUT).then(() => { throw new Error('Tiempo agotado'); })]);
      const unexpected = openApps.flatMap(app => app.errors);
      if (unexpected.length) throw new Error(`Errores en la página: ${unexpected.join(' | ')}`);
    } catch (e) {
      error = e.message || String(e);
    }
    results.push({ name, error });
    const line = document.createElement('li');
    line.textContent = `${error ? 'FALLA' : 'ok'} · ${name}${error ? ` · ${error}` : ''}`;
    document.querySelector('#results').append(line);
  }
  await resetStorage();
  return JSON.stringify({ results });
}

addEventListener('load', () => { window.testReport = runTests(); });
