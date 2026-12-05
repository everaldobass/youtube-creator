import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cifrar, criptografiaDisponivel, decifrar, ehSegredo } from '../src/common/cripto.ts';

test('classifica segredos pelo nome da variável', () => {
  assert.equal(ehSegredo('GEMINI_API_KEY'), true);
  assert.equal(ehSegredo('FISH_API_KEY'), true);
  assert.equal(ehSegredo('SUPABASE_SERVICE_ROLE_KEY'), true);
  assert.equal(ehSegredo('GEMINI_MODEL_TEXT'), false);
  assert.equal(ehSegredo('FISH_VOICE_ID'), false);
});

test('sem SETTINGS_SECRET os valores ficam em claro e decifram igual', () => {
  assert.equal(criptografiaDisponivel(), false);
  const gravado = cifrar('segredo');
  assert.deepEqual(gravado, { valor: 'segredo', criptografado: false });
  assert.equal(decifrar(gravado.valor, gravado.criptografado), 'segredo');
});

test('com SETTINGS_SECRET cifra em AES-GCM e decifra de volta', () => {
  process.env.SETTINGS_SECRET = 'uma-chave-mestra-de-teste-123';
  try {
    assert.equal(criptografiaDisponivel(), true);
    const gravado = cifrar('chave-super-secreta');
    assert.equal(gravado.criptografado, true);
    assert.ok(!gravado.valor.includes('chave-super-secreta'));
    assert.equal(decifrar(gravado.valor, true), 'chave-super-secreta');

    // Qualquer alteração nos dados cifrados invalida a autenticação (GCM).
    const partes = gravado.valor.split(':');
    partes[3] = (partes[3][0] === 'A' ? 'B' : 'A') + partes[3].slice(1);
    assert.equal(decifrar(partes.join(':'), true), '');
  } finally {
    delete process.env.SETTINGS_SECRET;
  }
});
