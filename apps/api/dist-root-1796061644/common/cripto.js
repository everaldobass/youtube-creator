"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ehSegredo = ehSegredo;
exports.criptografiaDisponivel = criptografiaDisponivel;
exports.cifrar = cifrar;
exports.decifrar = decifrar;
const node_crypto_1 = require("node:crypto");
const ALGORITMO = 'aes-256-gcm';
const VERSAO = 'v1';
/** `true` para chaves de API/tokens que não podem ficar em claro no banco. */
function ehSegredo(nome) {
    return /(?:^|_)(?:API_?KEY|KEY|TOKEN|SECRET|SENHA|PASSWORD)(?:_|$)/i.test(nome);
}
function chaveMestre() {
    const segredo = process.env.SETTINGS_SECRET;
    if (!segredo || segredo.length < 16)
        return null;
    return (0, node_crypto_1.createHash)('sha256').update(segredo, 'utf8').digest();
}
function criptografiaDisponivel() {
    return chaveMestre() !== null;
}
/** Cifra em AES-256-GCM. Sem SETTINGS_SECRET devolve o texto em claro. */
function cifrar(texto) {
    const chave = chaveMestre();
    if (!chave)
        return { valor: texto, criptografado: false };
    const iv = (0, node_crypto_1.randomBytes)(12);
    const cipher = (0, node_crypto_1.createCipheriv)(ALGORITMO, chave, iv);
    const dados = Buffer.concat([cipher.update(texto, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return {
        valor: [VERSAO, iv.toString('base64'), tag.toString('base64'), dados.toString('base64')].join(':'),
        criptografado: true,
    };
}
/** Decifra; valores antigos em claro (`criptografado: false`) passam direto. */
function decifrar(valor, criptografado) {
    if (!criptografado)
        return valor;
    const chave = chaveMestre();
    if (!chave)
        return '';
    const partes = valor.split(':');
    if (partes.length !== 4 || partes[0] !== VERSAO)
        return '';
    try {
        const [, ivB64, tagB64, dadosB64] = partes;
        const decipher = (0, node_crypto_1.createDecipheriv)(ALGORITMO, chave, Buffer.from(ivB64, 'base64'));
        decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
        return Buffer.concat([
            decipher.update(Buffer.from(dadosB64, 'base64')),
            decipher.final(),
        ]).toString('utf8');
    }
    catch {
        return '';
    }
}
