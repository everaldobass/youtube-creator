import type { Readable } from 'node:stream';

/**
 * Camada de armazenamento de arquivos (imagens, áudios, exports).
 * O banco guarda só a "key". No MVP o driver é o disco local; para o
 * Supabase Storage basta implementar esta interface e trocar STORAGE_DRIVER.
 *
 * Vídeos podem ter centenas de MB: use `criarLeitura`/`tamanho` para servir
 * downloads em streaming, sem carregar o arquivo inteiro na memória.
 */
export interface StorageDriver {
  put(key: string, data: Buffer, contentType?: string): Promise<void>;
  /** Copia um arquivo local para o storage sem carregá-lo inteiro na memória. */
  putArquivo(key: string, caminhoLocal: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  /** Stream de leitura (download de MP4/ZIP sem buffer completo), opcionalmente a partir de um byte. */
  criarLeitura(key: string, opcoes?: { inicio?: number; fim?: number }): Promise<Readable>;
  /** Tamanho em bytes (para Content-Length). */
  tamanho(key: string): Promise<number>;
  remove(key: string): Promise<void>;
  /** Remove tudo sob um prefixo (ex.: `projects/<id>` ao apagar um projeto). */
  removePrefix(prefix: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

export const STORAGE_DRIVER = Symbol('STORAGE_DRIVER');
