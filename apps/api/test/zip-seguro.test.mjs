import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZipInvalidoError, validarCaminhoZip } from '../src/import/zip-seguro.ts';

test('aceita caminhos relativos comuns', () => {
  assert.doesNotThrow(() => validarCaminhoZip('cenas/cena-01.wav'));
  assert.doesNotThrow(() => validarCaminhoZip('projeto.json'));
});

test('rejeita path traversal e caminhos absolutos', () => {
  for (const nome of ['../segredo.txt', 'cenas/../../x.wav', '/etc/passwd', 'C:\\Windows\\x.dll']) {
    assert.throws(() => validarCaminhoZip(nome), ZipInvalidoError, nome);
  }
});

test('rejeita nomes vazios ou com caractere nulo', () => {
  assert.throws(() => validarCaminhoZip(''), ZipInvalidoError);
  assert.throws(() => validarCaminhoZip('cena\u0000.wav'), ZipInvalidoError);
});
