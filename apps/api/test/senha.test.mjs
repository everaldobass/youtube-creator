import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashSenha, hashToken, verificarSenha } from '../src/auth/senha.ts';

test('hash de senha não guarda a senha em claro e verifica corretamente', async () => {
  const hash = await hashSenha('senha-secreta-123');
  assert.ok(!hash.includes('senha-secreta-123'));
  assert.equal(await verificarSenha('senha-secreta-123', hash), true);
  assert.equal(await verificarSenha('senha-errada', hash), false);
});

test('dois hashes da mesma senha usam salts diferentes', async () => {
  const [a, b] = await Promise.all([hashSenha('mesma-senha'), hashSenha('mesma-senha')]);
  assert.notEqual(a, b);
  assert.equal(await verificarSenha('mesma-senha', a), true);
  assert.equal(await verificarSenha('mesma-senha', b), true);
});

test('hash inválido nunca autentica', async () => {
  assert.equal(await verificarSenha('x', ''), false);
  assert.equal(await verificarSenha('x', 'texto-quebrado'), false);
});

test('token de sessão é guardado só como hash', () => {
  const token = 'abc123';
  const hash = hashToken(token);
  assert.notEqual(hash, token);
  assert.equal(hash.length, 64);
  assert.equal(hashToken(token), hash);
});
