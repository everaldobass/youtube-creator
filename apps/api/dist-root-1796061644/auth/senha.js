"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.hashSenha = hashSenha;
exports.verificarSenha = verificarSenha;
exports.hashToken = hashToken;
const node_crypto_1 = require("node:crypto");
const node_util_1 = require("node:util");
const scrypt = (0, node_util_1.promisify)(node_crypto_1.scrypt);
/** Parâmetros do scrypt. N=16384 mantém ~50 ms por hash em hardware comum. */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;
/** Formato: `scrypt$N$r$p$saltBase64$hashBase64`. */
async function hashSenha(senha) {
    const salt = (0, node_crypto_1.randomBytes)(16);
    const hash = await scrypt(senha, salt, KEYLEN, { N, r: R, p: P });
    return ['scrypt', N, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
}
/** Comparação em tempo constante. Retorna false para hash ausente/inválido. */
async function verificarSenha(senha, armazenado) {
    if (!armazenado)
        return false;
    const partes = armazenado.split('$');
    if (partes.length !== 6 || partes[0] !== 'scrypt')
        return false;
    const [, nTxt, rTxt, pTxt, saltB64, hashB64] = partes;
    const n = Number(nTxt);
    const r = Number(rTxt);
    const p = Number(pTxt);
    if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p))
        return false;
    try {
        const esperado = Buffer.from(hashB64, 'base64');
        const calculado = await scrypt(senha, Buffer.from(saltB64, 'base64'), esperado.length, {
            N: n,
            r,
            p,
        });
        return esperado.length === calculado.length && (0, node_crypto_1.timingSafeEqual)(esperado, calculado);
    }
    catch {
        return false;
    }
}
/** Hash de tamanho fixo usado para comparar tokens opacos (sessão, reset). */
function hashToken(token) {
    // sha256 é suficiente: o token já é aleatório de 256 bits.
    return (0, node_crypto_1.createHash)('sha256').update(token).digest('hex');
}
