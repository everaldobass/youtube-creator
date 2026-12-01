"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupabaseStorageDriver = void 0;
const node_stream_1 = require("node:stream");
const node_fs_1 = require("node:fs");
const encode = (chave) => chave
    .split('/')
    .filter(Boolean)
    .map(encodeURIComponent)
    .join('/');
/**
 * Driver do Supabase Storage usando a API REST (`/storage/v1`), sem SDK.
 *
 * URLs assinadas: o bucket deve ser **privado**; a API entrega os bytes pelo
 * backend (streaming), então nenhum link direto é exposto ao navegador.
 */
class SupabaseStorageDriver {
    base;
    chave;
    bucket;
    constructor(opcoes) {
        this.base = opcoes.url.replace(/\/+$/, '');
        this.chave = opcoes.serviceRoleKey;
        this.bucket = opcoes.bucket;
    }
    headers(extra = {}) {
        return {
            Authorization: `Bearer ${this.chave}`,
            apikey: this.chave,
            ...extra,
        };
    }
    objeto(chave) {
        return `${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encode(chave)}`;
    }
    async verificar(res, acao) {
        if (res.ok)
            return res;
        const detalhe = await res.text().catch(() => '');
        throw new Error(`Supabase Storage falhou ao ${acao} (HTTP ${res.status})${detalhe ? `: ${detalhe.slice(0, 300)}` : ''}`);
    }
    async put(key, data, contentType = 'application/octet-stream') {
        await this.verificar(await fetch(this.objeto(key), {
            method: 'POST',
            headers: this.headers({ 'Content-Type': contentType, 'x-upsert': 'true' }),
            body: new Uint8Array(data),
        }), `enviar ${key}`);
    }
    /** Envia um arquivo do disco sem carregá-lo inteiro na memória. */
    async putArquivo(key, caminhoLocal) {
        const blob = await (0, node_fs_1.openAsBlob)(caminhoLocal);
        await this.verificar(await fetch(this.objeto(key), {
            method: 'POST',
            headers: this.headers({ 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' }),
            body: blob,
        }), `enviar ${key}`);
    }
    async get(key) {
        const res = await this.verificar(await fetch(this.objeto(key), { headers: this.headers() }), `ler ${key}`);
        return Buffer.from(await res.arrayBuffer());
    }
    async criarLeitura(key, opcoes) {
        const cabecalhos = this.headers(opcoes?.inicio !== undefined
            ? { Range: `bytes=${opcoes.inicio}-${opcoes.fim ?? ''}` }
            : {});
        const res = await this.verificar(await fetch(this.objeto(key), { headers: cabecalhos }), `ler ${key}`);
        if (!res.body)
            throw new Error(`Supabase Storage devolveu resposta vazia para ${key}`);
        return node_stream_1.Readable.fromWeb(res.body);
    }
    async tamanho(key) {
        const res = await this.verificar(await fetch(this.objeto(key), { method: 'HEAD', headers: this.headers() }), `medir ${key}`);
        const tamanho = Number(res.headers.get('content-length') ?? '');
        if (!Number.isFinite(tamanho))
            throw new Error(`Tamanho desconhecido para ${key}`);
        return tamanho;
    }
    async remove(key) {
        await this.verificar(await fetch(`${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}`, {
            method: 'DELETE',
            headers: this.headers({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ prefixes: [key] }),
        }), `apagar ${key}`);
    }
    /** Lista recursivamente e apaga em lotes (a API aceita até 1000 por chamada). */
    async removePrefix(prefix) {
        const pendentes = [prefix.replace(/\/+$/, '')];
        const chaves = [];
        while (pendentes.length) {
            const pasta = pendentes.pop();
            const res = await this.verificar(await fetch(`${this.base}/storage/v1/object/list/${encodeURIComponent(this.bucket)}`, {
                method: 'POST',
                headers: this.headers({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ prefix: pasta, limit: 1000, offset: 0 }),
            }), `listar ${prefix}`);
            const itens = (await res.json());
            for (const item of itens) {
                const caminho = `${pasta}/${item.name}`;
                // `id` nulo indica "pasta" no Storage do Supabase.
                if (item.id === null)
                    pendentes.push(caminho);
                else
                    chaves.push(caminho);
            }
        }
        for (let i = 0; i < chaves.length; i += 100) {
            const lote = chaves.slice(i, i + 100);
            await this.verificar(await fetch(`${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}`, {
                method: 'DELETE',
                headers: this.headers({ 'Content-Type': 'application/json' }),
                body: JSON.stringify({ prefixes: lote }),
            }), `apagar ${prefix}`);
        }
    }
    async exists(key) {
        const res = await fetch(this.objeto(key), { method: 'HEAD', headers: this.headers() });
        return res.ok;
    }
}
exports.SupabaseStorageDriver = SupabaseStorageDriver;
