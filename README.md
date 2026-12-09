# Calculadora SHA-2

Calculadora web de SHA-224, SHA-256, SHA-384, SHA-512, SHA-512/224 y SHA-512/256.
Ejecuta **el archivo Python original del grupo** en el navegador mediante Pyodide; muestra los seis hashes a la vez.

## Uso

- **Texto UTF-8:** acepta letras de cualquier idioma, tildes, ñ, números, símbolos y emojis. Conserva espacios, mayúsculas y formas Unicode, sin filtros. El texto vacío es válido.
- **Archivo:** acepta cualquier tipo y calcula sus bytes originales, incluidos BOM y finales de línea. Un archivo vacío también es válido.
- Los seis hashes se actualizan automáticamente al escribir, elegir un ejemplo o seleccionar un archivo. Cada resultado tiene un botón para copiar. Para comparar con otra calculadora, selecciona el algoritmo y pega su hash hexadecimal en la sección de referencia.
- El editor del navegador representa los saltos de línea como LF. Para conservar exactamente un archivo con CRLF u otra codificación, utiliza Archivo.

La primera carga descarga Pyodide desde su CDN. Los cálculos se realizan en un Worker para mantener la interfaz disponible; los textos y archivos no se envían a un servidor. Se puede cancelar un cálculo y reintentar si la carga falla.

La pestaña **Codigo** muestra cinco fragmentos comentados del algoritmo real: relleno, expansión de palabras, funciones sigma, rondas y salida. Al volver a **Calculadora** se conserva la entrada y los resultados.

## Desarrollo

Requiere Node.js 22 o posterior y Python 3.10 o posterior. No hay dependencias npm.

```sh
npm test
npm run build
npm run dev
```

Abre `http://127.0.0.1:4173`. Vuelve a ejecutar el comando después de editar los archivos. La carpeta `dist/` contiene la página completa para publicar.

La implementación Python también funciona por consola:

```sh
python3 codigo/sha2.py --texto '¡Hola, Perú! @#$%&* ñ 😊'
python3 codigo/sha2.py --variante sha512-256 --texto abc
python3 codigo/sha2.py --archivo resultados/acta_original.txt
```

## GitHub Pages

El workflow `.github/workflows/deploy.yml` ejecuta las pruebas, prepara `dist/` y publica cada push a `main`. En **Settings → Pages → Build and deployment**, selecciona **GitHub Actions** si todavía no está configurado.

Dirección del proyecto: https://elquesohelado.github.io/Alberti_Fleissner/

Todas las rutas de recursos son relativas para funcionar bajo el nombre del repositorio. El archivo Python que utiliza la página se copia directamente desde `codigo/sha2.py`, sin mantener una segunda implementación.
