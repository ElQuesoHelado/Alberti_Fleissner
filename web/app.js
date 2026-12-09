import { ALGORITHMS, EXAMPLES, encodeText, checkReference } from './algorithms.js';

const get = id => document.getElementById(id);
const text = get('text');
const file = get('file');
const cards = new Map();
let mode = 'text';
let worker;
let engine = 'loading';
let busy = false;
let requestId = 0;
let results = null;
let activeRequestId = null;
let pending = true;
let timer = null;
let composing = false;

function selectPage(page) {
  for (const name of ['calculator', 'code']) {
    const selected = name === page;
    get(`${name}-tab`).setAttribute('aria-selected', String(selected));
    get(`${name}-tab`).tabIndex = selected ? 0 : -1;
    get(`${name}-panel`).hidden = !selected;
  }
}

for (const name of ['calculator', 'code']) {
  get(`${name}-tab`).addEventListener('click', () => selectPage(name));
  get(`${name}-tab`).addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'calculator' : event.key === 'End' ? 'code'
      : name === 'calculator' ? 'code' : 'calculator';
    selectPage(next);
    get(`${next}-tab`).focus();
  });
}
selectPage('calculator');

for (const algorithm of ALGORITHMS) {
  const card = document.createElement('article');
  card.className = `hash-card${algorithm.id === 'sha256' ? ' featured' : ''}`;
  card.dataset.algorithm = algorithm.id;
  card.innerHTML = `<div class="hash-heading"><div><h3>${algorithm.name}</h3><p>${algorithm.bits} bits · ${algorithm.bits / 4} caracteres</p></div><button type="button" class="copy-button" disabled aria-label="Copiar ${algorithm.name}">Copiar</button></div><code class="hash-value empty" tabindex="0" aria-label="Resultado ${algorithm.name}">El hash aparecerá aquí.</code>`;
  const output = card.querySelector('code');
  const button = card.querySelector('button');
  button.addEventListener('click', async () => {
    if (!results) return;
    try {
      await navigator.clipboard.writeText(results[algorithm.id]);
      get('results-message').textContent = `${algorithm.name} copiado al portapapeles.`;
    } catch {
      get('results-message').textContent = 'No se pudo copiar. Selecciona el hash y cópialo manualmente.';
    }
  });
  get('results').append(card);
  cards.set(algorithm.id, { output, button });
  get('reference-algorithm').add(new Option(algorithm.name, algorithm.id));
}
get('reference-algorithm').value = 'sha256';

function updateControls() {
  get('cancel').hidden = !busy;
  get('retry').hidden = engine !== 'error';
  get('results').setAttribute('aria-busy', String(busy));
}

function updateReference() {
  const status = checkReference(get('reference-algorithm').value, get('reference').value, results);
  const message = get('verification-message');
  message.textContent = status.message;
  message.dataset.state = status.state;
}

function clearResults() {
  results = null;
  for (const { output, button } of cards.values()) {
    output.textContent = 'El hash aparecerá aquí.';
    output.classList.add('empty');
    button.disabled = true;
  }
  get('results-message').textContent = mode === 'file' && !file.files.length
    ? 'Selecciona un archivo para calcular sus hashes.'
    : 'Los hashes se actualizan automáticamente al escribir o seleccionar un archivo.';
  updateReference();
}

function showError(message) {
  get('operation-error').textContent = message;
  get('operation-error').hidden = false;
}

function startWorker() {
  engine = 'loading';
  get('engine-message').textContent = 'Preparando calculadora… La primera carga puede tardar.';
  updateControls();
  try {
    const active = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker = active;
    active.onmessage = ({ data }) => {
      if (worker !== active) return;
      if (data.type === 'ready') {
        engine = 'ready';
        get('engine-message').textContent = 'Calculadora lista. Los datos se procesan en tu navegador.';
        updateControls();
        runPending();
        return;
      }
      if (data.type === 'init-error') {
        engine = 'error';
        busy = false;
        get('engine-message').textContent = data.message;
        updateControls();
        return;
      }
      if (data.id !== activeRequestId || !busy) return;
      busy = false;
      activeRequestId = null;
      if (data.id !== requestId) {
        updateControls();
        runPending();
        return;
      }
      if (data.type === 'result') {
        results = data.results;
        for (const algorithm of ALGORITHMS) {
          const { output, button } = cards.get(algorithm.id);
          output.textContent = results[algorithm.id];
          output.classList.remove('empty');
          button.disabled = false;
        }
        get('results-message').textContent = 'Los seis hashes corresponden a la entrada actual.';
        get('engine-message').textContent = 'Cálculo completado.';
        updateReference();
      } else {
        showError(data.message);
        get('engine-message').textContent = 'No se pudo completar el cálculo. Pulsa Reintentar.';
        engine = 'error';
      }
      updateControls();
      runPending();
    };
    active.onerror = event => {
      event.preventDefault();
      if (worker !== active) return;
      busy = false;
      engine = 'error';
      clearResults();
      get('engine-message').textContent = 'No se pudo cargar la calculadora. Comprueba tu conexión y pulsa Reintentar.';
      updateControls();
    };
  } catch {
    engine = 'error';
    get('engine-message').textContent = 'No se pudo iniciar la calculadora. Abre la página en un navegador actualizado y reintenta.';
    updateControls();
  }
}

function invalidate(delay = 0) {
  requestId++;
  clearTimeout(timer);
  timer = null;
  pending = true;
  clearResults();
  get('operation-error').hidden = true;
  if (engine === 'idle') startWorker();
  if (engine === 'ready' && !busy) get('engine-message').textContent = 'Actualizando hashes…';
  updateControls();
  if (delay) {
    timer = setTimeout(() => { timer = null; runPending(); }, delay);
  } else {
    runPending();
  }
}

function updateSize() {
  const selected = file.files[0];
  get('input-size').textContent = mode === 'text'
    ? `${encodeText(text.value).byteLength.toLocaleString('es-PE')} bytes UTF-8`
    : selected ? `${selected.size.toLocaleString('es-PE')} bytes originales` : 'Ningún archivo seleccionado';
  get('file-name').textContent = selected ? selected.name : 'Cualquier tipo de archivo, incluidos archivos vacíos.';
}

function selectMode(next) {
  if (next === mode) return;
  mode = next;
  for (const kind of ['text', 'file']) {
    const selected = kind === mode;
    get(`${kind}-tab`).setAttribute('aria-selected', String(selected));
    get(`${kind}-tab`).tabIndex = selected ? 0 : -1;
    get(`${kind}-panel`).hidden = !selected;
  }
  invalidate();
  updateSize();
}

for (const kind of ['text', 'file']) {
  const tab = get(`${kind}-tab`);
  tab.addEventListener('click', () => selectMode(kind));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 'text' : event.key === 'End' ? 'file' : mode === 'text' ? 'file' : 'text';
    selectMode(next);
    get(`${next}-tab`).focus();
  });
}
text.addEventListener('input', () => { invalidate(250); updateSize(); });
text.addEventListener('compositionstart', () => { composing = true; });
text.addEventListener('compositionend', () => { composing = false; invalidate(250); updateSize(); });
file.addEventListener('change', () => { invalidate(); updateSize(); });
get('reference').addEventListener('input', updateReference);
get('reference-algorithm').addEventListener('change', updateReference);

for (const button of document.querySelectorAll('[data-example]')) {
  button.addEventListener('click', () => {
    selectMode('text');
    text.value = EXAMPLES[button.dataset.example];
    invalidate();
    updateSize();
    text.focus();
  });
}

async function runPending() {
  if (!pending || timer !== null || composing || busy || engine !== 'ready') return;
  if (mode === 'file' && !file.files.length) {
    pending = false;
    get('engine-message').textContent = 'Selecciona un archivo.';
    return;
  }
  const id = requestId;
  activeRequestId = id;
  pending = false;
  busy = true;
  clearResults();
  get('operation-error').hidden = true;
  get('engine-message').textContent = 'Calculando… Puedes cancelar en cualquier momento.';
  updateControls();
  try {
    const buffer = mode === 'text' ? encodeText(text.value).buffer : await file.files[0].arrayBuffer();
    if (id !== activeRequestId) return;
    if (id !== requestId) {
      busy = false;
      activeRequestId = null;
      updateControls();
      runPending();
      return;
    }
    worker.postMessage({ type: 'hash', id, buffer }, [buffer]);
  } catch {
    if (id !== activeRequestId) return;
    busy = false;
    activeRequestId = null;
    if (id !== requestId) {
      updateControls();
      runPending();
      return;
    }
    showError('No se pudo leer la entrada. Selecciona el archivo de nuevo o reintenta.');
    engine = 'error';
    get('engine-message').textContent = 'No se pudo completar el cálculo. Pulsa Reintentar.';
    updateControls();
  }
}

get('cancel').addEventListener('click', () => {
  requestId++;
  clearTimeout(timer);
  timer = null;
  pending = false;
  busy = false;
  activeRequestId = null;
  worker?.terminate();
  worker = null;
  engine = 'idle';
  clearResults();
  get('engine-message').textContent = 'Cálculo cancelado. Edita la entrada para volver a calcular.';
  get('results-message').textContent = 'Cálculo cancelado.';
  updateControls();
});
get('retry').addEventListener('click', () => {
  worker?.terminate();
  pending = true;
  get('operation-error').hidden = true;
  startWorker();
});
window.addEventListener('pagehide', () => { clearTimeout(timer); timer = null; worker?.terminate(); });
window.addEventListener('pageshow', event => {
  if (event.persisted) { busy = false; activeRequestId = null; pending = true; clearResults(); startWorker(); }
});
updateSize();
startWorker();
