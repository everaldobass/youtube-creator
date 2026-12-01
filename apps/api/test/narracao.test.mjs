import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aplicarPronuncia,
  textoFalado,
  textoParaNarracao,
} from '../src/media/narracao.ts';

test('narração natural marca pausas e tom de conversa', () => {
  const saida = textoParaNarracao('Olá, mundo. Tudo bem?', '', true);
  assert.match(saida, /^\[calm] /);
  assert.match(saida, /mundo\. \[break]/);
  assert.match(saida, /bem\? \[break]/);
});

test('sem narração natural o texto volta limpo', () => {
  const saida = textoParaNarracao('Olá, mundo. Tudo bem?', '', false);
  assert.equal(saida, 'Olá, mundo. Tudo bem?');
  assert.doesNotMatch(saida, /\[break]|\[calm]/);
});

test('vírgula de número decimal não vira pausa', () => {
  const saida = textoParaNarracao('O valor é 3,5 reais.', '', true);
  assert.match(saida, /3,5 reais/);
});

test('pronúncia respeita palavras inteiras', () => {
  assert.equal(aplicarPronuncia('O IBGE divulgou.', 'IBGE=ibige'), 'O ibige divulgou.');
  assert.equal(aplicarPronuncia('IBGEs não mudam.', 'IBGE=ibige'), 'IBGEs não mudam.');
});

test('textoFalado só normaliza em pt-BR', () => {
  assert.equal(textoFalado('12/03/2026', 'pt-BR'), '12 de 03 de 2026');
  assert.equal(textoFalado('12/03/2026', 'en'), '12/03/2026');
});
