# Laboratorio SHA-2

Página estática en español para calcular las seis funciones SHA-2 con el Python original del Grupo 2.

- `codigo/sha2.py` es la implementación canónica. La web ejecuta ese mismo archivo con Pyodide, en un Worker de tipo módulo. No sustituirlo por una biblioteca de hashes.
- `web/` contiene la interfaz y el Worker; `scripts/build.mjs` prepara `dist/` sin dependencias npm.
- El texto se codifica como UTF-8 conservando espacios, tildes, mayúsculas y formas Unicode. Los archivos se leen como bytes exactos. No añadir filtros ni normalización.
- Las seis variantes deben identificarse correctamente: SHA-224 y SHA-512/224 son distintas, al igual que SHA-256 y SHA-512/256.
- Ejecutar `npm test` y `npm run build` antes de publicar. GitHub Actions despliega `main` en GitHub Pages.
- Pyodide tiene una versión fijada en `web/worker.js`. La primera carga requiere conexión al CDN; los datos de entrada nunca se envían allí.
