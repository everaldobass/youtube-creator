import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const AJUDA = 'FFmpeg não encontrado. No Ubuntu instale com: sudo apt install ffmpeg';

/** Timeout padrão por chamada (2 min). Renderizações longas passam o seu próprio. */
const TIMEOUT_PADRAO_MS = Number(process.env.FFMPEG_TIMEOUT_MS ?? 120_000);
/** Threads por processo: evita que 2 renders consumam todos os núcleos. */
const THREADS = process.env.FFMPEG_THREADS ?? '';
/** Pasta base de temporários (fora de tmpfs quando configurada). */
const TMP_BASE = process.env.FFMPEG_TMP_DIR || tmpdir();

@Injectable()
export class FfmpegService implements OnModuleInit {
  private readonly log = new Logger(FfmpegService.name);

  async onModuleInit() {
    // Remove restos de execuções interrompidas (SIGKILL/OOM não passam pelo finally).
    // Só pastas `ytc-*` com mais de 6 h: nunca apaga arquivos de outros processos.
    const LIMITE_MS = 6 * 60 * 60 * 1000;
    try {
      const entradas = await fs.readdir(TMP_BASE, { withFileTypes: true });
      let removidas = 0;
      for (const entrada of entradas) {
        if (!entrada.isDirectory() || !entrada.name.startsWith('ytc-')) continue;
        const caminho = join(TMP_BASE, entrada.name);
        const info = await fs.stat(caminho).catch(() => null);
        if (!info || Date.now() - info.mtimeMs < LIMITE_MS) continue;
        await fs.rm(caminho, { recursive: true, force: true }).catch(() => undefined);
        removidas++;
      }
      if (removidas) this.log.log(`${removidas} pasta(s) temporária(s) antiga(s) removida(s).`);
    } catch {
      /* pasta inacessível: segue normalmente */
    }
  }

  private base(args: string[]): string[] {
    return [
      '-hide_banner',
      '-nostdin',
      '-loglevel',
      'error',
      ...(THREADS ? ['-threads', THREADS] : []),
      ...args,
    ];
  }

  /**
   * `execFile` exige timeout inteiro: cálculos como `segundos * 2_000 + 30_000`
   * podem gerar float (ex.: 3940064.0000000005) e derrubar o Node com
   * ERR_OUT_OF_RANGE. Arredonda para cima e respeita o limite do libuv.
   */
  private timeout(ms?: number): number {
    const limite = 2 ** 31 - 1; // maxDuration do libuv em ms (~24,8 dias)
    const bruto = ms ?? TIMEOUT_PADRAO_MS;
    if (!Number.isFinite(bruto) || bruto <= 0) return TIMEOUT_PADRAO_MS;
    return Math.min(Math.ceil(bruto), limite);
  }

  run(args: string[], opcoes?: { timeoutMs?: number }): Promise<void> {
    return new Promise((resolve, reject) => {
      const inicio = Date.now();
      execFile(
        'ffmpeg',
        this.base(args),
        { maxBuffer: 20 * 1024 * 1024, timeout: this.timeout(opcoes?.timeoutMs), killSignal: 'SIGKILL' },
        (err, _out, stderr) => {
          if (!err) return resolve();
          if ((err as NodeJS.ErrnoException).code === 'ENOENT') return reject(new Error(AJUDA));
          const detalhe = stderr.trim().split('\n').slice(-5).join(' ');
          if ((err as { killed?: boolean }).killed) {
            this.log.error(`FFmpeg excedeu ${this.timeout(opcoes?.timeoutMs)}ms e foi encerrado.`);
            return reject(new Error('O FFmpeg passou do tempo limite e foi encerrado.'));
          }
          this.log.error(`FFmpeg falhou em ${Date.now() - inicio}ms: ${detalhe || err.message}`);
          reject(new Error(`FFmpeg falhou: ${detalhe || err.message}`));
        },
      );
    });
  }

  /** Igual a `run`, mas devolve a saída padrão em binário (ex.: quadro cru do rawvideo). */
  runBuffer(args: string[], limiteMb = 128, opcoes?: { timeoutMs?: number }): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      execFile(
        'ffmpeg',
        this.base(args),
        {
          encoding: 'buffer',
          maxBuffer: limiteMb * 1024 * 1024,
          timeout: this.timeout(opcoes?.timeoutMs),
          killSignal: 'SIGKILL',
        },
        (err, stdout, stderr) => {
          if (!err) return resolve(stdout as Buffer);
          if ((err as NodeJS.ErrnoException).code === 'ENOENT') return reject(new Error(AJUDA));
          if ((err as { killed?: boolean }).killed) {
            return reject(new Error('O FFmpeg passou do tempo limite e foi encerrado.'));
          }
          const detalhe = (stderr as Buffer).toString().trim().split('\n').slice(-5).join(' ');
          this.log.error(`FFmpeg (buffer) falhou: ${detalhe || err.message}`);
          reject(new Error(`FFmpeg falhou: ${detalhe || err.message}`));
        },
      );
    });
  }

  /** Igual a `run`, mas devolve o stderr (é onde o silencedetect informa as pausas). */
  capture(args: string[], opcoes?: { timeoutMs?: number }): Promise<string> {
    return new Promise((resolve, reject) => {
      execFile(
        'ffmpeg',
        ['-hide_banner', '-nostdin', '-loglevel', 'info', ...args],
        {
          maxBuffer: 20 * 1024 * 1024,
          timeout: this.timeout(opcoes?.timeoutMs),
          killSignal: 'SIGKILL',
        },
        (err, _out, stderr) => {
          if (!err) return resolve(stderr);
          if ((err as NodeJS.ErrnoException).code === 'ENOENT') return reject(new Error(AJUDA));
          if ((err as { killed?: boolean }).killed) {
            return reject(new Error('O FFmpeg passou do tempo limite e foi encerrado.'));
          }
          this.log.error(`FFmpeg (capture) falhou: ${stderr.trim().slice(-800)}`);
          reject(new Error(`FFmpeg falhou: ${stderr.trim().split('\n').slice(-5).join(' ') || err.message}`));
        },
      );
    });
  }

  async comPastaTemporaria<T>(fn: (dir: string) => Promise<T>): Promise<T> {
    const dir = await fs.mkdtemp(join(TMP_BASE, 'ytc-'));
    try {
      return await fn(dir);
    } finally {
      await fs.rm(dir, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /** Recorta e redimensiona a imagem para o tamanho exato (ex.: 1280x720), em JPEG. */
  redimensionar(entrada: Buffer, largura: number, altura: number): Promise<Buffer> {
    return this.comPastaTemporaria(async (dir) => {
      const inp = join(dir, 'in');
      const out = join(dir, 'out.jpg');
      await fs.writeFile(inp, entrada);
      await this.run([
        '-y', '-i', inp,
        '-vf', `scale=${largura}:${altura}:force_original_aspect_ratio=increase,crop=${largura}:${altura}`,
        '-frames:v', '1', '-q:v', '2', out,
      ]);
      return fs.readFile(out);
    });
  }
}
