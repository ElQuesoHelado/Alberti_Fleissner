"""Validacion: vectores publicados y oraculo externo opcional OpenSSL.
Vectores: RFC 6234 y ejemplos SHA-2 de NIST (abc, incluidas SHA-512/t).
OpenSSL se usa SOLO para contrastar pruebas; el algoritmo no lo invoca.
"""
import json
import shutil
import subprocess
import unittest
from pathlib import Path
from sha2 import sha2, _K, _IV_T

ABC = {
 'sha224': '23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7',
 'sha256': 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
 'sha384': 'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
 'sha512': 'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
 'sha512-224': '4634270f707b6a54daae7530460842e20e37ed265ceee9a43e8924aa',
 'sha512-256': '53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23',
}
LONGITUDES = [0,1,2,3,54,55,56,57,63,64,65,110,111,112,113,127,128,129,255,256,1024]


class PruebasSHA2(unittest.TestCase):
    def test_vectores_abc_seis_variantes(self):
        for variante, esperado in ABC.items():
            with self.subTest(variante=variante):
                self.assertEqual(sha2(b'abc', variante), esperado)

    def test_sha256_vectores_adicionales(self):
        vectores = [
          (b'', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'),
          (b'abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq',
           '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'),
          (b'a' * 1000000, 'cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0')]
        for datos, esperado in vectores:
            with self.subTest(longitud=len(datos)):
                self.assertEqual(sha2(datos), esperado)

    def test_constantes_e_iv(self):
        self.assertEqual(_K[32][0], 0x428a2f98)
        self.assertEqual(_K[32][-1], 0xc67178f2)
        self.assertEqual(_K[64][-1], 0x6c44198c4a475817)
        self.assertEqual(_IV_T[224][0], 0x8c3d37c819544da2)
        self.assertEqual(_IV_T[256][0], 0x22312194fc2bf72c)

    def test_entradas_invalidas(self):
        with self.assertRaises(TypeError):
            sha2('abc')
        with self.assertRaises(ValueError):
            sha2(b'abc', 'sha3')

    @unittest.skipUnless(shutil.which('openssl'), 'OpenSSL no instalado; contraste opcional')
    def test_contraste_externo(self):
        casos = [bytes((i * 37 + 11) % 256 for i in range(n)) for n in LONGITUDES]
        casos += ['Misael Jesús Palomino Rivadeneyra'.encode('utf-8'), bytes(range(256))]
        for variante in ABC:
            for datos in casos:
                with self.subTest(variante=variante, longitud=len(datos)):
                    resultado = subprocess.run(['openssl', 'dgst', '-' + variante, '-binary'],
                                               input=datos, capture_output=True, check=True)
                    self.assertEqual(sha2(datos, variante), resultado.stdout.hex())


if __name__ == '__main__':
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(PruebasSHA2)
    resultado = unittest.TextTestRunner(verbosity=2).run(suite)
    resumen = {'metodos': resultado.testsRun, 'fallos': len(resultado.failures),
               'errores': len(resultado.errors), 'omitidos': len(resultado.skipped),
               'vectores_publicados': 9,
               'contrastes_externos': 6 * (len(LONGITUDES) + 2) if shutil.which('openssl') else 0,
               'correcto': resultado.wasSuccessful()}
    destino = Path(__file__).resolve().parent.parent / 'resultados' / 'pruebas.json'
    destino.write_text(json.dumps(resumen, indent=2), encoding='utf-8')
    raise SystemExit(0 if resultado.wasSuccessful() else 1)
