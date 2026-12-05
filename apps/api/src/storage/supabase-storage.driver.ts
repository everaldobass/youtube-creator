import type { Readable } from 'node:stream';
import { Readable as ReadableStream } from 'node:stream';
import { openAsBlob } from 'node:fs';
import { StorageDriver } from './storage.service';

interface OpcoesSupabase {
  /** Ex.: https://abcdefgh.supabase.co */
  url: string;
  /** service_role: fica só no backend, nunca no navegador. */
  serviceRoleKey: string;
  bucket: string;
}

const encode = (chave: string) =>
  chave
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
export class SupabaseStorageDriver implements StorageDriver {
  private readonly base: string;
  private readonly chave: string;
  private readonly bucket: string;

  constructor(opcoes: OpcoesSupabase) {
    this.base = opcoes.url.replace(/\/+$/, '');
    this.chave = opcoes.serviceRoleKey;
    this.bucket = opcoes.bucket;
  }

  private headers(extra: Record<string, string> = {}): Record<string, string> {
    return {
      Authorization: `Bearer ${this.chave}`,
      apikey: this.chave,
      ...extra,
    };
  }

  private objeto(chave: string): string {
    return `${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encode(chave)}`;
  }

  private async verificar(res: Response, acao: string): Promise<Response> {
    if (res.ok) return res;
    const detalhe = await res.text().catch(() => '');
    throw new Error(
      `Supabase Storage falhou ao ${acao} (HTTP ${res.status})${detalhe ? `: ${detalhe.slice(0, 300)}` : ''}`,
    );
  }

  async put(key: string, data: Buffer, contentType = 'application/octet-stream'): Promise<void> {
    await this.verificar(
      await fetch(this.objeto(key), {
        method: 'POST',
        headers: this.headers({ 'Content-Type': contentType, 'x-upsert': 'true' }),
        body: new Uint8Array(data),
      }),
      `enviar ${key}`,
    );
  }

  /** Envia um arquivo do disco sem carregá-lo inteiro na memória. */
  async putArquivo(key: string, caminhoLocal: string): Promise<void> {
    const blob = await openAsBlob(caminhoLocal);
    await this.verificar(
      await fetch(this.objeto(key), {
        method: 'POST',
        headers: this.headers({ 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'true' }),
        body: blob,
      }),
      `enviar ${key}`,
    );
  }

  async get(key: string): Promise<Buffer> {
    const res = await this.verificar(await fetch(this.objeto(key), { headers: this.headers() }), `ler ${key}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async criarLeitura(key: string, opcoes?: { inicio?: number; fim?: number }): Promise<Readable> {
    const cabecalhos = this.headers(
      opcoes?.inicio !== undefined
        ? { Range: `bytes=${opcoes.inicio}-${opcoes.fim ?? ''}` }
        : {},
    );
    const res = await this.verificar(await fetch(this.objeto(key), { headers: cabecalhos }), `ler ${key}`);
    if (!res.body) throw new Error(`Supabase Storage devolveu resposta vazia para ${key}`);
    return ReadableStream.fromWeb(res.body as Parameters<typeof ReadableStream.fromWeb>[0]);
  }

  async tamanho(key: string): Promise<number> {
    const res = await this.verificar(
      await fetch(this.objeto(key), { method: 'HEAD', headers: this.headers() }),
      `medir ${key}`,
    );
    const tamanho = Number(res.headers.get('content-length') ?? '');
    if (!Number.isFinite(tamanho)) throw new Error(`Tamanho desconhecido para ${key}`);
    return tamanho;
  }

  async remove(key: string): Promise<void> {
    await this.verificar(
      await fetch(`${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}`, {
        method: 'DELETE',
        headers: this.headers({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ prefixes: [key] }),
      }),
      `apagar ${key}`,
    );
  }

  /** Lista recursivamente e apaga em lotes (a API aceita até 1000 por chamada). */
  async removePrefix(prefix: string): Promise<void> {
    const pendentes = [prefix.replace(/\/+$/, '')];
    const chaves: string[] = [];
    while (pendentes.length) {
      const pasta = pendentes.pop()!;
      const res = await this.verificar(
        await fetch(`${this.base}/storage/v1/object/list/${encodeURIComponent(this.bucket)}`, {
          method: 'POST',
          headers: this.headers({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ prefix: pasta, limit: 1000, offset: 0 }),
        }),
        `listar ${prefix}`,
      );
      const itens = (await res.json()) as { name: string; id: string | null }[];
      for (const item of itens) {
        const caminho = `${pasta}/${item.name}`;
        // `id` nulo indica "pasta" no Storage do Supabase.
        if (item.id === null) pendentes.push(caminho);
        else chaves.push(caminho);
      }
    }
    for (let i = 0; i < chaves.length; i += 100) {
      const lote = chaves.slice(i, i + 100);
      await this.verificar(
        await fetch(`${this.base}/storage/v1/object/${encodeURIComponent(this.bucket)}`, {
          method: 'DELETE',
          headers: this.headers({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ prefixes: lote }),
        }),
        `apagar ${prefix}`,
      );
    }
  }

  async exists(key: string): Promise<boolean> {
    const res = await fetch(this.objeto(key), { method: 'HEAD', headers: this.headers() });
    return res.ok;
  }
}
