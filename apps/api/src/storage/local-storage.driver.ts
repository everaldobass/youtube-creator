import { createReadStream } from 'fs';
import { promises as fs } from 'fs';
import { randomUUID } from 'crypto';
import { dirname, join, normalize, resolve, sep } from 'path';
import type { Readable } from 'stream';
import { StorageDriver } from './storage.service';

export class LocalStorageDriver implements StorageDriver {
  private readonly root: string;

  constructor(rootDir: string) {
    this.root = resolve(rootDir);
  }

  private pathFor(key: string): string {
    if (!key || key === '.' || key === '/' || key.trim() === '') {
      throw new Error('Chave de arquivo inválida');
    }
    const full = resolve(join(this.root, normalize(key)));
    if (full !== this.root && !full.startsWith(this.root + sep)) {
      throw new Error('Chave de arquivo inválida');
    }
    return full;
  }

  /** Grava em arquivo temporário e renomeia: nunca deixa um MP4 truncado. */
  async put(key: string, data: Buffer): Promise<void> {
    const file = this.pathFor(key);
    await fs.mkdir(dirname(file), { recursive: true });
    const tmp = `${file}.${randomUUID()}.tmp`;
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, file);
  }

  async putArquivo(key: string, caminhoLocal: string): Promise<void> {
    const file = this.pathFor(key);
    await fs.mkdir(dirname(file), { recursive: true });
    const tmp = `${file}.${randomUUID()}.tmp`;
    await fs.copyFile(caminhoLocal, tmp);
    await fs.rename(tmp, file);
  }

  get(key: string): Promise<Buffer> {
    return fs.readFile(this.pathFor(key));
  }

  async criarLeitura(key: string, opcoes?: { inicio?: number; fim?: number }): Promise<Readable> {
    return createReadStream(this.pathFor(key), { start: opcoes?.inicio, end: opcoes?.fim });
  }

  async tamanho(key: string): Promise<number> {
    const info = await fs.stat(this.pathFor(key));
    return info.size;
  }

  async remove(key: string): Promise<void> {
    await fs.rm(this.pathFor(key), { force: true });
  }

  async removePrefix(prefix: string): Promise<void> {
    await fs.rm(this.pathFor(prefix), { recursive: true, force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      await fs.access(this.pathFor(key));
      return true;
    } catch {
      return false;
    }
  }
}
