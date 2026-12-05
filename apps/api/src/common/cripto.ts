import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITMO = 'aes-256-gcm';
const VERSAO = 'v1';

/** `true` para chaves de API/tokens que não podem ficar em claro no banco. */
export function ehSegredo(nome: string): boolean {
  return /(?:^|_)(?:API_?KEY|KEY|TOKEN|SECRET|SENHA|PASSWORD)(?:_|$)/i.test(nome);
}

function chaveMestre(): Buffer | null {
  const segredo = process.env.SETTINGS_SECRET;
  if (!segredo || segredo.length < 16) return null;
  return createHash('sha256').update(segredo, 'utf8').digest();
}

export function criptografiaDisponivel(): boolean {
  return chaveMestre() !== null;
}

/** Cifra em AES-256-GCM. Sem SETTINGS_SECRET devolve o texto em claro. */
export function cifrar(texto: string): { valor: string; criptografado: boolean } {
  const chave = chaveMestre();
  if (!chave) return { valor: texto, criptografado: false };
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITMO, chave, iv);
  const dados = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    valor: [VERSAO, iv.toString('base64'), tag.toString('base64'), dados.toString('base64')].join(':'),
    criptografado: true,
  };
}

/** Decifra; valores antigos em claro (`criptografado: false`) passam direto. */
export function decifrar(valor: string, criptografado: boolean): string {
  if (!criptografado) return valor;
  const chave = chaveMestre();
  if (!chave) return '';
  const partes = valor.split(':');
  if (partes.length !== 4 || partes[0] !== VERSAO) return '';
  try {
    const [, ivB64, tagB64, dadosB64] = partes;
    const decipher = createDecipheriv(ALGORITMO, chave, Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([
      decipher.update(Buffer.from(dadosB64, 'base64')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return '';
  }
}
