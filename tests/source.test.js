import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const source = readFileSync(new URL('../codigo/sha2.py', import.meta.url), 'utf8');
const normalize = line => line.split('#')[0].trim();
const statements = source.split('\n').map(normalize).filter(Boolean);
const snippets = [...html.matchAll(/<code data-source="([^"]+)">([\s\S]*?)<\/code>/g)];
const decode = value => value.replace(/<[^>]*>/g, '')
  .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&#x27;', "'")
  .replaceAll('&quot;', '"').replaceAll('&amp;', '&');

test('los cinco fragmentos conservan las operaciones y el orden del código real', () => {
  assert.deepEqual(snippets.map(item => item[1]), ['padding', 'words', 'mixing', 'rounds', 'output']);
  for (const [ , name, encoded] of snippets) {
    const code = decode(encoded);
    assert.match(code, /#/u, `El fragmento ${name} debe estar comentado`);
    let position = -1;
    for (const line of code.split('\n').map(normalize).filter(Boolean)) {
      position = statements.indexOf(line, position + 1);
      assert.notEqual(position, -1, `La operación ${line} de ${name} debe corresponder al algoritmo real`);
    }
  }
});

test('la página ofrece Codigo y omite los elementos retirados del pie', () => {
  assert.match(html, /id="code-tab"[^>]*>Codigo<\/button>/u);
  assert.doesNotMatch(html, /<footer|Repositorio del proyecto|Los cálculos se realizan en tu navegador/u);
});
