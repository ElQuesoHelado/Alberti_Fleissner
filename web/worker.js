import { ALGORITHMS } from './algorithms.js';

const PYODIDE_URL = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';

async function initialize() {
  const { loadPyodide } = await import(`${PYODIDE_URL}pyodide.mjs`);
  const pyodide = await loadPyodide({ indexURL: PYODIDE_URL });
  const response = await fetch(new URL('./codigo/sha2.py', import.meta.url));
  if (!response.ok) throw new Error('No se pudo cargar la implementación SHA-2.');
  // Import the original file as a module: its command-line main() is not executed.
  pyodide.FS.writeFile('/home/pyodide/sha2.py', await response.text());
  const module = pyodide.pyimport('sha2');
  return { pyodide, hash: module.sha2, makeBytes: pyodide.globals.get('bytes') };
}

const ready = initialize();
ready.then(() => self.postMessage({ type: 'ready' })).catch(() => {
  self.postMessage({ type: 'init-error', message: 'No se pudo preparar la calculadora. Comprueba tu conexión y pulsa Reintentar.' });
});

self.onmessage = async ({ data }) => {
  if (data.type !== 'hash') return;
  let view;
  let bytes;
  try {
    const { pyodide, hash, makeBytes } = await ready;
    view = pyodide.toPy(new Uint8Array(data.buffer));
    // sha2() requires Python bytes, not a JS proxy or Python memoryview.
    bytes = makeBytes(view);
    const results = Object.fromEntries(ALGORITHMS.map(({ id }) => [id, hash(bytes, id)]));
    self.postMessage({ type: 'result', id: data.id, results });
  } catch {
    self.postMessage({ type: 'error', id: data.id, message: 'No se pudieron calcular los hashes. Prueba de nuevo o utiliza una entrada más pequeña.' });
  } finally {
    bytes?.destroy?.();
    view?.destroy?.();
  }
};
