"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FfmpegService = void 0;
const common_1 = require("@nestjs/common");
const child_process_1 = require("child_process");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const AJUDA = 'FFmpeg não encontrado. No Ubuntu instale com: sudo apt install ffmpeg';
let FfmpegService = class FfmpegService {
    run(args) {
        return new Promise((resolve, reject) => {
            (0, child_process_1.execFile)('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { maxBuffer: 20 * 1024 * 1024 }, (err, _out, stderr) => {
                if (!err)
                    return resolve();
                if (err.code === 'ENOENT')
                    return reject(new Error(AJUDA));
                reject(new Error(`FFmpeg falhou: ${stderr.trim().split('\n').slice(-3).join(' ') || err.message}`));
            });
        });
    }
    /** Igual a `run`, mas devolve a saída padrão em binário (ex.: quadro cru do rawvideo). */
    runBuffer(args, limiteMb = 128) {
        return new Promise((resolve, reject) => {
            (0, child_process_1.execFile)('ffmpeg', ['-hide_banner', '-loglevel', 'error', ...args], { encoding: 'buffer', maxBuffer: limiteMb * 1024 * 1024 }, (err, stdout, stderr) => {
                if (!err)
                    return resolve(stdout);
                if (err.code === 'ENOENT')
                    return reject(new Error(AJUDA));
                const detalhe = stderr.toString().trim().split('\n').slice(-3).join(' ');
                reject(new Error(`FFmpeg falhou: ${detalhe || err.message}`));
            });
        });
    }
    /** Igual a `run`, mas devolve o stderr (é onde o silencedetect informa as pausas). */
    capture(args) {
        return new Promise((resolve, reject) => {
            (0, child_process_1.execFile)('ffmpeg', ['-hide_banner', '-loglevel', 'info', ...args], { maxBuffer: 20 * 1024 * 1024 }, (err, _out, stderr) => {
                if (!err)
                    return resolve(stderr);
                if (err.code === 'ENOENT')
                    return reject(new Error(AJUDA));
                reject(new Error(`FFmpeg falhou: ${stderr.trim().split('\n').slice(-3).join(' ') || err.message}`));
            });
        });
    }
    async comPastaTemporaria(fn) {
        const dir = await fs_1.promises.mkdtemp((0, path_1.join)((0, os_1.tmpdir)(), 'ytc-'));
        try {
            return await fn(dir);
        }
        finally {
            await fs_1.promises.rm(dir, { recursive: true, force: true });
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
exports.FfmpegService = FfmpegService = __decorate([
    (0, common_1.Injectable)()
], FfmpegService);
