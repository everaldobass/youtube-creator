"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var FfmpegService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.FfmpegService = void 0;
const common_1 = require("@nestjs/common");
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const AJUDA = 'FFmpeg não encontrado. No Ubuntu instale com: sudo apt install ffmpeg';
/** Timeout padrão por chamada (2 min). Renderizações longas passam o seu próprio. */
const TIMEOUT_PADRAO_MS = Number(process.env.FFMPEG_TIMEOUT_MS ?? 120_000);
/** Threads por processo: evita que 2 renders consumam todos os núcleos. */
const THREADS = process.env.FFMPEG_THREADS ?? '';
/** Pasta base de temporários (fora de tmpfs quando configurada). */
const TMP_BASE = process.env.FFMPEG_TMP_DIR || (0, os_1.tmpdir)();
let FfmpegService = FfmpegService_1 = class FfmpegService {
    log = new common_1.Logger(FfmpegService_1.name);
    async onModuleInit() {
        // Remove restos de execuções interrompidas (SIGKILL/OOM não passam pelo finally).
        // Só pastas `ytc-*` com mais de 6 h: nunca apaga arquivos de outros processos.
        const LIMITE_MS = 6 * 60 * 60 * 1000;
        try {
            const entradas = await fs_1.promises.readdir(TMP_BASE, { withFileTypes: true });
            let removidas = 0;
            for (const entrada of entradas) {
                if (!entrada.isDirectory() || !entrada.name.startsWith('ytc-'))
                    continue;
                const caminho = (0, path_1.join)(TMP_BASE, entrada.name);
                const info = await fs_1.promises.stat(caminho).catch(() => null);
                if (!info || Date.now() - info.mtimeMs < LIMITE_MS)
                    continue;
                await fs_1.promises.rm(caminho, { recursive: true, force: true }).catch(() => undefined);
                removidas++;
            }
            if (removidas)
                this.log.log(`${removidas} pasta(s) temporária(s) antiga(s) removida(s).`);
        }
        catch {
            /* pasta inacessível: segue normalmente */
        }
    }
    base(args) {
        return [
            '-hide_banner',
            '-nostdin',
            '-loglevel',
            'error',
            ...(THREADS ? ['-threads', THREADS] : []),
            ...args,
        ];
    }
    timeout(ms) {
        return ms ?? TIMEOUT_PADRAO_MS;
    }
    run(args, opcoes) {
        return new Promise((resolve, reject) => {
            const inicio = Date.now();
            (0, child_process_1.execFile)('ffmpeg', this.base(args), { maxBuffer: 20 * 1024 * 1024, timeout: this.timeout(opcoes?.timeoutMs), killSignal: 'SIGKILL' }, (err, _out, stderr) => {
                if (!err)
                    return resolve();
                if (err.code === 'ENOENT')
                    return reject(new Error(AJUDA));
                const detalhe = stderr.trim().split('\n').slice(-5).join(' ');
                if (err.killed) {
                    this.log.error(`FFmpeg excedeu ${this.timeout(opcoes?.timeoutMs)}ms e foi encerrado.`);
                    return reject(new Error('O FFmpeg passou do tempo limite e foi encerrado.'));
                }
                this.log.error(`FFmpeg falhou em ${Date.now() - inicio}ms: ${detalhe || err.message}`);
                reject(new Error(`FFmpeg falhou: ${detalhe || err.message}`));
            });
        });
    }
    /** Igual a `run`, mas devolve a saída padrão em binário (ex.: quadro cru do rawvideo). */
    runBuffer(args, limiteMb = 128, opcoes) {
        return new Promise((resolve, reject) => {
            (0, child_process_1.execFile)('ffmpeg', this.base(args), {
                encoding: 'buffer',
                maxBuffer: limiteMb * 1024 * 1024,
                timeout: this.timeout(opcoes?.timeoutMs),
                killSignal: 'SIGKILL',
            }, (err, stdout, stderr) => {
                if (!err)
                    return resolve(stdout);
                if (err.code === 'ENOENT')
                    return reject(new Error(AJUDA));
                if (err.killed) {
                    return reject(new Error('O FFmpeg passou do tempo limite e foi encerrado.'));
                }
                const detalhe = stderr.toString().trim().split('\n').slice(-5).join(' ');
                this.log.error(`FFmpeg (buffer) falhou: ${detalhe || err.message}`);
                reject(new Error(`FFmpeg falhou: ${detalhe || err.message}`));
            });
        });
    }
    /** Igual a `run`, mas devolve o stderr (é onde o silencedetect informa as pausas). */
    capture(args, opcoes) {
        return new Promise((resolve, reject) => {
            (0, child_process_1.execFile)('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'info', ...args], {
                maxBuffer: 20 * 1024 * 1024,
                timeout: this.timeout(opcoes?.timeoutMs),
                killSignal: 'SIGKILL',
            }, (err, _out, stderr) => {
                if (!err)
                    return resolve(stderr);
                if (err.code === 'ENOENT')
                    return reject(new Error(AJUDA));
                if (err.killed) {
                    return reject(new Error('O FFmpeg passou do tempo limite e foi encerrado.'));
                }
                this.log.error(`FFmpeg (capture) falhou: ${stderr.trim().slice(-800)}`);
                reject(new Error(`FFmpeg falhou: ${stderr.trim().split('\n').slice(-5).join(' ') || err.message}`));
            });
        });
    }
    async comPastaTemporaria(fn) {
        const dir = await fs_1.promises.mkdtemp((0, path_1.join)(TMP_BASE, 'ytc-'));
        try {
            return await fn(dir);
        }
        finally {
            await fs_1.promises.rm(dir, { recursive: true, force: true }).catch(() => undefined);
        }
    }
    /** Recorta e redimensiona a imagem para o tamanho exato (ex.: 1280x720), em JPEG. */
    redimensionar(entrada, largura, altura) {
        return this.comPastaTemporaria(async (dir) => {
            const inp = (0, path_1.join)(dir, 'in');
            const out = (0, path_1.join)(dir, 'out.jpg');
            await fs_1.promises.writeFile(inp, entrada);
            await this.run([
                '-y', '-i', inp,
                '-vf', `scale=${largura}:${altura}:force_original_aspect_ratio=increase,crop=${largura}:${altura}`,
                '-frames:v', '1', '-q:v', '2', out,
            ]);
            return fs_1.promises.readFile(out);
        });
    }
};
exports.FfmpegService = FfmpegService;
exports.FfmpegService = FfmpegService = FfmpegService_1 = __decorate([
    (0, common_1.Injectable)()
], FfmpegService);
