import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const files = (await readdir(new URL('web/', root))).sort();
const hash = createHash('sha256');
for (const file of files) {
  hash.update(file).update(await readFile(new URL(`web/${file}`, root)));
}
hash.update(await readFile(new URL('codigo/sha2.py', root)));
const version = hash.digest('hex').slice(0, 12);
await rm(dist, { recursive: true, force: true });
await cp(new URL('web/', root), dist, { recursive: true });
// A changed page must request matching JS, worker, Python and CSS, not cached assets from a previous release.
for (const file of files.filter(name => /\.(html|js)$/.test(name))) {
  const path = new URL(file, dist);
  const content = await readFile(path, 'utf8');
  await writeFile(path, content.replace(/(['"])(\.\/[^'"\s]+\.(?:js|css|py))\1/g,
    (_, quote, asset) => `${quote}${asset}?v=${version}${quote}`));
}
await mkdir(new URL('codigo/', dist), { recursive: true });
await cp(new URL('codigo/sha2.py', root), new URL('codigo/sha2.py', dist));
await cp(new URL('resultados/', root), new URL('ejemplos/', dist), { recursive: true });
await writeFile(new URL('.nojekyll', dist), '');
console.log(`Página lista en ${fileURLToPath(dist)}`);
