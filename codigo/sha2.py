"""Familia SHA-2 desde cero. Sin hashlib ni bibliotecas criptograficas.
Autores del trabajo (Grupo 2):
Alva Cornejo Jose Javier
Carpio Paiva Cesar Gonzalo
Palomino Rivadeneyra Misael Jesus
Zapana Pariapaza Gonzalo Rodrigo.
Referencia matematica: FIPS 180-4, secciones 4, 5 y 6.
"""
from math import isqrt


def _primos(cantidad):
    primos = []
    candidato = 2
    while len(primos) < cantidad:
        if all(candidato % p for p in primos if p * p <= candidato):
            primos.append(candidato)
        candidato += 1
    return primos


def _raiz_cubica_entera(n):
    """Piso de la raiz cubica, con enteros y busqueda binaria exacta."""
    bajo, alto = 0, 1 << ((n.bit_length() + 2) // 3)
    while bajo + 1 < alto:
        medio = (bajo + alto) // 2
        if medio ** 3 <= n:
            bajo = medio
        else:
            alto = medio
    return bajo


_PRIMOS = _primos(80)
# floor(2**w * raiz_cubica(p)) mod 2**w: parte fraccionaria.
_K = {w: tuple(_raiz_cubica_entera(p << (3 * w)) & ((1 << w) - 1)
               for p in _PRIMOS[:rondas])
      for w, rondas in ((32, 64), (64, 80))}


def _iv_raices(primos, bits_raiz, bits_salida):
    return tuple(isqrt(p << (2 * bits_raiz)) & ((1 << bits_salida) - 1)
                 for p in primos)


_IV256 = _iv_raices(_PRIMOS[:8], 32, 32)
_IV512 = _iv_raices(_PRIMOS[:8], 64, 64)
_IV224 = _iv_raices(_PRIMOS[8:16], 64, 32)
_IV384 = _iv_raices(_PRIMOS[8:16], 64, 64)


def _rotar(x, n, w):
    return ((x >> n) | (x << (w - n))) & ((1 << w) - 1)


def _procesar(datos, w, iv, bits_salida):
    """Motor comun: relleno, expansion, compresion y serializacion."""
    mascara = (1 << w) - 1
    bloque_bytes = 16 * (w // 8)
    longitud_bytes = w // 4  # 8 para SHA-256; 16 para SHA-512.
    longitud_bits = len(datos) * 8
    if longitud_bits >= 1 << (8 * longitud_bytes):
        raise ValueError("Mensaje fuera del limite del estandar")
    mensaje = bytearray(datos)
    mensaje.append(0x80)
    ceros = (bloque_bytes - longitud_bytes - len(mensaje)) % bloque_bytes
    mensaje.extend(b'\x00' * ceros)
    mensaje.extend(longitud_bits.to_bytes(longitud_bytes, 'big'))
    estado = list(iv)
    if w == 32:
        s0, s1 = (7, 18, 3), (17, 19, 10)
        S0, S1 = (2, 13, 22), (6, 11, 25)
    else:
        s0, s1 = (1, 8, 7), (19, 61, 6)
        S0, S1 = (28, 34, 39), (14, 18, 41)

    def pequena(x, t):
        return _rotar(x, t[0], w) ^ _rotar(x, t[1], w) ^ (x >> t[2])

    def grande(x, t):
        return _rotar(x, t[0], w) ^ _rotar(x, t[1], w) ^ _rotar(x, t[2], w)

    for inicio in range(0, len(mensaje), bloque_bytes):
        bloque = mensaje[inicio:inicio + bloque_bytes]
        paso = w // 8
        W = [int.from_bytes(bloque[j:j + paso], 'big')
             for j in range(0, bloque_bytes, paso)]
        for t in range(16, len(_K[w])):
            W.append((pequena(W[t-2], s1) + W[t-7]
                      + pequena(W[t-15], s0) + W[t-16]) & mascara)
        a, b, c, d, e, f, g, h = estado
        for t, constante in enumerate(_K[w]):
            elegir = (e & f) ^ ((~e) & g)
            mayoria = (a & b) ^ (a & c) ^ (b & c)
            T1 = (h + grande(e, S1) + elegir + constante + W[t]) & mascara
            T2 = (grande(a, S0) + mayoria) & mascara
            a, b, c, d, e, f, g, h = (
                (T1 + T2) & mascara, a, b, c,
                (d + T1) & mascara, e, f, g)
        estado = [(x + y) & mascara for x, y in
                  zip(estado, (a, b, c, d, e, f, g, h))]
    completo = b''.join(x.to_bytes(w // 8, 'big') for x in estado)
    return completo[:bits_salida // 8]


# FIPS 180-4, 5.3.6: IV propio para SHA-512/t, no simple truncamiento.
_IV_T = {}
for _t in (224, 256):
    _modificado = tuple(x ^ 0xa5a5a5a5a5a5a5a5 for x in _IV512)
    _resumen = _procesar(f'SHA-512/{_t}'.encode('ascii'), 64, _modificado, 512)
    _IV_T[_t] = tuple(int.from_bytes(_resumen[j:j+8], 'big')
                      for j in range(0, 64, 8))

_VARIANTES = {
    'sha224': (32, _IV224, 224),
    'sha256': (32, _IV256, 256),
    'sha384': (64, _IV384, 384),
    'sha512': (64, _IV512, 512),
    'sha512-224': (64, _IV_T[224], 224),
    'sha512-256': (64, _IV_T[256], 256),
}


def sha2(datos, variante='sha256'):
    """Recibe bytes y devuelve el resumen hexadecimal en minusculas."""
    if not isinstance(datos, bytes):
        raise TypeError("Se requieren bytes; use texto.encode('utf-8')")
    if variante not in _VARIANTES:
        raise ValueError("Variante SHA-2 desconocida")
    return _procesar(datos, *_VARIANTES[variante]).hex()


def main():
    import argparse
    from pathlib import Path
    parser = argparse.ArgumentParser(description='SHA-2 sin librerias criptograficas')
    parser.add_argument('--variante', choices=_VARIANTES, default='sha256')
    entrada = parser.add_mutually_exclusive_group(required=True)
    entrada.add_argument('--texto', help='Texto codificado como UTF-8, sin salto adicional')
    entrada.add_argument('--archivo', type=Path, help='Archivo leido como bytes exactos')
    parser.add_argument('--verificar', help='Resumen hexadecimal de referencia confiable')
    args = parser.parse_args()
    try:
        datos = args.texto.encode('utf-8') if args.texto is not None else args.archivo.read_bytes()
    except OSError as error:
        parser.error(str(error))
    resumen = sha2(datos, args.variante)
    if args.verificar is not None:
        esperado = args.verificar.strip().lower()
        if len(esperado) != len(resumen) or any(c not in '0123456789abcdef' for c in esperado):
            parser.error('El resumen esperado tiene longitud o caracteres incorrectos')
        coincide = resumen == esperado
        print('INTEGRIDAD COINCIDENTE' if coincide else 'ARCHIVO DIFERENTE')
        print(resumen)
        raise SystemExit(0 if coincide else 1)
    print(resumen)


if __name__ == '__main__':
    main()
