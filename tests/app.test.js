import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const navigation = html.match(/<script id="page-navigation">([\s\S]*?)<\/script>/)[1];

class Element {
  constructor() {
    this.listeners = new Map();
    this.attributes = new Map();
    this.children = [];
    this.value = '';
    this.files = [];
    this.dataset = {};
    this.classList = { add() {}, remove() {} };
  }
  addEventListener(name, handler) { this.listeners.set(name, handler); }
  emit(name, data = {}) { return this.listeners.get(name)?.(data); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  append(child) { this.children.push(child); }
  add(option) { this.children.push(option); }
  focus() {}
  querySelector(selector) {
    if (!this[selector]) this[selector] = new Element();
    return this[selector];
  }
}

async function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, new Element());
    return elements.get(id);
  };
  const examples = ['sentence', 'mixed', 'symbols', 'accents', 'emoji', 'empty'].map(name => {
    const button = new Element(); button.dataset.example = name; return button;
  });
  class Worker {
    static instances = [];
    constructor() { this.messages = []; Worker.instances.push(this); }
    postMessage(data) { this.messages.push(data); }
    emit(data) { this.onmessage?.({ data }); }
    terminate() { this.terminated = true; }
  }
  const previous = new Map();
  for (const [name, value] of Object.entries({
    document: { getElementById: get, createElement: () => new Element(), querySelectorAll: () => examples },
    window: new Element(), Worker, Option: class { constructor(text, value) { this.text = text; this.value = value; } },
  })) {
    previous.set(name, Object.getOwnPropertyDescriptor(globalThis, name));
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
  }
  t.after(() => {
    for (const [name, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete globalThis[name];
    }
  });
  runInNewContext(navigation, { document: globalThis.document });
  await import(`../web/app.js?test=${Math.random()}`);
  const worker = Worker.instances[0];
  const finish = (message, value = 'digest') => {
    const results = Object.fromEntries(['sha224', 'sha256', 'sha384', 'sha512', 'sha512-224', 'sha512-256'].map(id => [id, value]));
    worker.emit({ type: 'result', id: message.id, results });
  };
  const flush = async () => { await Promise.resolve(); await Promise.resolve(); };
  const output = () => get('results').children[1].querySelector('code').textContent;
  return { get, worker, Worker, examples, finish, flush, output };
}

test('calcula vacío al cargar y agrupa la escritura rápida en una solicitud', async t => {
  const { get, worker, finish, output } = await setup(t);
  worker.emit({ type: 'ready' });
  assert.equal(worker.messages.length, 1);
  assert.equal(worker.messages[0].buffer.byteLength, 0);
  finish(worker.messages[0]);
  for (const value of ['h', 'ho', 'hola']) {
    get('text').value = value; get('text').emit('input');
    t.mock.timers.tick(100);
  }
  assert.equal(worker.messages.length, 1);
  assert.equal(output(), 'El hash aparecerá aquí.');
  t.mock.timers.tick(150);
  assert.equal(worker.messages.length, 2);
  assert.equal(new TextDecoder().decode(worker.messages[1].buffer), 'hola');
  finish(worker.messages[1], 'hola-digest');
  assert.equal(output(), 'hola-digest');
});

test('descarta resultados antiguos y conserva únicamente la última entrada pendiente', async t => {
  const { get, worker, Worker, finish, output } = await setup(t);
  worker.emit({ type: 'ready' });
  for (const value of ['primero', 'último 😊']) {
    get('text').value = value; get('text').emit('input'); t.mock.timers.tick(250);
  }
  assert.equal(worker.messages.length, 1);
  finish(worker.messages[0], 'obsoleto');
  assert.equal(output(), 'El hash aparecerá aquí.');
  assert.equal(worker.messages.length, 2);
  assert.equal(new TextDecoder().decode(worker.messages[1].buffer), 'último 😊');
  finish(worker.messages[1], 'actual');
  assert.equal(output(), 'actual');
  assert.equal(Worker.instances.length, 1);
  assert.equal(worker.terminated, undefined);
});

test('ejemplos, borrado y archivos calculan sin botón y conservan bytes', async t => {
  const { get, worker, examples, finish, flush } = await setup(t);
  worker.emit({ type: 'ready' }); finish(worker.messages.at(-1));
  examples.find(button => button.dataset.example === 'symbols').emit('click');
  assert.equal(new TextDecoder().decode(worker.messages.at(-1).buffer), '@#$%&*+-=!?');
  finish(worker.messages.at(-1));
  get('text').value = ''; get('text').emit('input'); t.mock.timers.tick(250);
  assert.equal(worker.messages.at(-1).buffer.byteLength, 0);
  finish(worker.messages.at(-1));
  get('file-tab').emit('click');
  const binary = Uint8Array.of(255, 0, 13, 10);
  get('file').files = [{ name: 'prueba.bin', size: 4, arrayBuffer: async () => binary.buffer }];
  get('file').emit('change'); await flush();
  assert.deepEqual([...new Uint8Array(worker.messages.at(-1).buffer)], [...binary]);
});

test('un cambio durante la lectura de archivo evita publicar la lectura anterior', async t => {
  const { get, worker, finish, flush } = await setup(t);
  worker.emit({ type: 'ready' }); finish(worker.messages.at(-1));
  get('file-tab').emit('click');
  let resolveRead;
  get('file').files = [{ name: 'lento.bin', size: 4, arrayBuffer: () => new Promise(resolve => { resolveRead = resolve; }) }];
  get('file').emit('change');
  get('text-tab').emit('click');
  get('text').value = 'nuevo'; get('text').emit('input'); t.mock.timers.tick(250);
  resolveRead(new ArrayBuffer(4)); await flush();
  assert.equal(worker.messages.length, 2);
  assert.equal(new TextDecoder().decode(worker.messages.at(-1).buffer), 'nuevo');
});

test('cancelar suspende hasta editar y reintentar calcula la entrada vigente', async t => {
  const { get, worker, Worker } = await setup(t);
  worker.emit({ type: 'ready' });
  get('cancel').emit('click');
  t.mock.timers.tick(1000);
  assert.equal(worker.terminated, true);
  assert.equal(Worker.instances.length, 1);
  get('text').value = 'reintento'; get('text').emit('input'); t.mock.timers.tick(250);
  const next = Worker.instances[1];
  next.emit({ type: 'init-error', message: 'Error de conexión' });
  assert.equal(get('retry').hidden, false);
  get('retry').emit('click');
  const retry = Worker.instances[2]; retry.emit({ type: 'ready' });
  assert.equal(new TextDecoder().decode(retry.messages.at(-1).buffer), 'reintento');
});

test('espera a terminar la composición de caracteres antes de calcular', async t => {
  const { get, worker, finish } = await setup(t);
  worker.emit({ type: 'ready' }); finish(worker.messages.at(-1));
  get('text').emit('compositionstart');
  get('text').value = '中文'; get('text').emit('input'); t.mock.timers.tick(500);
  assert.equal(worker.messages.length, 1);
  get('text').emit('compositionend'); t.mock.timers.tick(250);
  assert.equal(new TextDecoder().decode(worker.messages.at(-1).buffer), '中文');
});

test('editar invalida inmediatamente copiar y comparar hasta recibir el resultado nuevo', async t => {
  const { get, worker, finish } = await setup(t);
  const digest = 'a'.repeat(64);
  get('reference').value = digest;
  worker.emit({ type: 'ready' }); finish(worker.messages.at(-1), digest);
  get('reference').emit('input');
  const copy = get('results').children[1].querySelector('button');
  assert.equal(copy.disabled, false);
  assert.equal(get('verification-message').dataset.state, 'match');
  get('text').value = 'otro'; get('text').emit('input');
  assert.equal(copy.disabled, true);
  assert.equal(get('verification-message').dataset.state, 'waiting');
  t.mock.timers.tick(250); finish(worker.messages.at(-1), 'b'.repeat(64));
  assert.equal(copy.disabled, false);
  assert.equal(get('verification-message').dataset.state, 'different');
});

test('las pestañas conservan entrada, referencia y resultados sin reiniciar el cálculo', async t => {
  const { get, worker, Worker, finish, output } = await setup(t);
  assert.equal(get('calculator-panel').hidden, false);
  assert.equal(get('code-panel').hidden, true);
  get('text').value = 'Hola 😊'; get('text').emit('input');
  worker.emit({ type: 'ready' }); t.mock.timers.tick(250);
  finish(worker.messages.at(-1), 'resultado');
  get('reference').value = 'a'.repeat(64);
  const requests = worker.messages.length;
  get('code-tab').emit('click');
  assert.equal(get('calculator-panel').hidden, true);
  assert.equal(get('code-panel').hidden, false);
  assert.equal(get('code-tab').attributes.get('aria-selected'), 'true');
  assert.equal(get('code-tab').tabIndex, 0);
  assert.equal(get('calculator-tab').tabIndex, -1);
  get('calculator-tab').emit('click');
  assert.equal(get('text').value, 'Hola 😊');
  assert.equal(get('reference').value, 'a'.repeat(64));
  assert.equal(output(), 'resultado');
  assert.equal(worker.messages.length, requests);
  assert.equal(Worker.instances.length, 1);
});

test('navega entre Calculadora y Codigo con flechas, Inicio y Fin', async t => {
  const { get } = await setup(t);
  const press = (tab, key) => {
    let prevented = false;
    get(tab).emit('keydown', { key, preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
  };
  press('calculator-tab', 'ArrowRight');
  assert.equal(get('code-panel').hidden, false);
  press('code-tab', 'ArrowLeft');
  assert.equal(get('calculator-panel').hidden, false);
  press('calculator-tab', 'End');
  assert.equal(get('code-panel').hidden, false);
  press('code-tab', 'Home');
  assert.equal(get('calculator-panel').hidden, false);
});

test('Codigo funciona aunque no se cargue ningún módulo de la calculadora', () => {
  const elements = Object.fromEntries(['calculator-tab', 'calculator-panel', 'code-tab', 'code-panel']
    .map(id => [id, new Element()]));
  // Only the actual inline navigation and four DOM elements: no imports, worker, Python or network.
  runInNewContext(navigation, { document: { getElementById: id => elements[id] } });
  elements['code-tab'].emit('click');
  assert.equal(elements['code-panel'].hidden, false);
  assert.equal(elements['calculator-panel'].hidden, true);
  elements['calculator-tab'].emit('click');
  assert.equal(elements['code-panel'].hidden, true);
  assert.equal(elements['calculator-panel'].hidden, false);
});
