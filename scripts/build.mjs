import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
await rm(dist, { recursive: true, force: true });
await cp(new URL('web/', root), dist, { recursive: true });
await mkdir(new URL('codigo/', dist), { recursive: true });
await cp(new URL('codigo/sha2.py', root), new URL('codigo/sha2.py', dist));
await cp(new URL('resultados/', root), new URL('ejemplos/', dist), { recursive: true });
await writeFile(new URL('.nojekyll', dist), '');
console.log(`Página lista en ${fileURLToPath(dist)}`);
