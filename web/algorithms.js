export const ALGORITHMS = Object.freeze([
  { id: 'sha224', name: 'SHA-224', bits: 224 },
  { id: 'sha256', name: 'SHA-256', bits: 256 },
  { id: 'sha384', name: 'SHA-384', bits: 384 },
  { id: 'sha512', name: 'SHA-512', bits: 512 },
  { id: 'sha512-224', name: 'SHA-512/224', bits: 224 },
  { id: 'sha512-256', name: 'SHA-512/256', bits: 256 },
]);

export const EXAMPLES = Object.freeze({
  sentence: 'La seguridad de los datos es importante',
  mixed: 'Hola! :)',
  symbols: '@#$%&*+-=!?',
  accents: 'El niño tomó café',
  emoji: 'Hola 😊',
  empty: '',
});

export function encodeText(text) {
  return new TextEncoder().encode(text);
}

export function checkReference(algorithmId, reference, results) {
  const algorithm = ALGORITHMS.find(item => item.id === algorithmId);
  if (!algorithm) throw new Error('Algoritmo desconocido.');
  const expected = reference.trim().toLowerCase();
  if (!expected) return { state: 'empty', message: 'Pega un hash de otra herramienta para comprobarlo.' };
  if (expected.length !== algorithm.bits / 4 || !/^[0-9a-f]+$/.test(expected)) {
    return { state: 'invalid', message: `Introduce únicamente los ${algorithm.bits / 4} caracteres hexadecimales de ${algorithm.name}.` };
  }
  if (!results) return { state: 'waiting', message: 'Esperando los hashes de la entrada actual para comparar.' };
  return results[algorithm.id] === expected
    ? { state: 'match', message: `Coincide: el hash ${algorithm.name} es idéntico.` }
    : { state: 'different', message: `No coincide. Comprueba el texto o archivo, el algoritmo y la codificación UTF-8.` };
}
