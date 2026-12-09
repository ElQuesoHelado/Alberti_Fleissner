import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

test('los recursos publicados llevan la misma versión para evitar módulos antiguos en caché', async () => {
  const root = new URL('../', import.meta.url);
  await import('../scripts/build.mjs?first');
  const dist = new URL('dist/', root);
  const html = readFileSync(new URL('index.html', dist), 'utf8');
  const version = html.match(/\.\/app\.js\?v=([a-f0-9]{12})/)[1];
  const expected = {
    'index.html': ['app.js', 'style.css'],
    'app.js': ['algorithms.js', 'worker.js'],
    'worker.js': ['algorithms.js', 'codigo/sha2.py'],
  };
  for (const [file, assets] of Object.entries(expected)) {
    const content = readFileSync(new URL(file, dist), 'utf8');
    for (const asset of assets) {
      assert.ok(content.includes(`./${asset}?v=${version}`), `${file} debe solicitar la versión vigente de ${asset}`);
      assert.ok(existsSync(new URL(asset, dist)));
    }
  }
  assert.ok(html.includes('<script id="page-navigation">'));
  assert.deepEqual(readFileSync(new URL('codigo/sha2.py', dist)), readFileSync(new URL('codigo/sha2.py', root)));
  await import('../scripts/build.mjs?second');
  assert.equal(readFileSync(new URL('index.html', dist), 'utf8'), html, 'La versión debe ser estable para el mismo contenido');
});
