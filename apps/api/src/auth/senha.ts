import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (
  senha: string,
  salt: Buffer,
  keylen: number,
  opcoes: { N: number; r: number; p: number },
) => Promise<Buffer>;

/** Parâmetros do scrypt. N=16384 mantém ~50 ms por hash em hardware comum. */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

/** Formato: `scrypt$N$r$p$saltBase64$hashBase64`. */
export async function hashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(senha, salt, KEYLEN, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
}

/** Comparação em tempo constante. Retorna false para hash ausente/inválido. */
export async function verificarSenha(senha: string, armazenado: string): Promise<boolean> {
  if (!armazenado) return false;
  const partes = armazenado.split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, nTxt, rTxt, pTxt, saltB64, hashB64] = partes;
  const n = Number(nTxt);
  const r = Number(rTxt);
  const p = Number(pTxt);
  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) return false;
  try {
    const esperado = Buffer.from(hashB64, 'base64');
    const calculado = await scrypt(senha, Buffer.from(saltB64, 'base64'), esperado.length, {
      N: n,
      r,
      p,
    });
    return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
  } catch {
    return false;
  }
}

/** Hash de tamanho fixo usado para comparar tokens opacos (sessão, reset). */
export function hashToken(token: string): string {
  // sha256 é suficiente: o token já é aleatório de 256 bits.
  return createHash('sha256').update(token).digest('hex');
}
