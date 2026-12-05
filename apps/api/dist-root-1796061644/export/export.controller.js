"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExportController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const export_service_1 = require("./export.service");
/** Nome de arquivo seguro para cabeçalhos HTTP (ASCII + RFC 5987). */
function nomeSeguro(nome) {
    const ascii = nome.normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '') || 'video.mp4';
    return { ascii, utf8: encodeURIComponent(nome) };
}
let ExportController = class ExportController {
    exp;
    constructor(exp) {
        this.exp = exp;
    }
    status(id) {
        return this.exp.status(id);
    }
    render(id) {
        return this.exp.render(id);
    }
    /**
     * Entrega o MP4 em streaming, com suporte a Range (o navegador consegue
     * buscar qualquer ponto do vídeo sem baixar tudo).
     */
    async mp4(id, download, range, res) {
        const bruto = range ? Number(/bytes=(\d+)/.exec(range)?.[1] ?? 0) : 0;
        const inicio = Number.isFinite(bruto) && bruto > 0 ? bruto : 0;
        const { stream, tamanho, nome } = await this.exp.mp4(id, inicio);
        const { ascii, utf8 } = nomeSeguro(nome);
        const disposicao = download === '1' ? 'attachment' : 'inline';
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `${disposicao}; filename="${ascii}"; filename*=UTF-8''${utf8}`);
        res.setHeader('Cache-Control', 'private, no-store');
        if (inicio > 0) {
            res.status(206);
            res.setHeader('Content-Range', `bytes ${inicio}-${tamanho - 1}/${tamanho}`);
            res.setHeader('Content-Length', String(tamanho - inicio));
        }
        else {
            res.setHeader('Content-Length', String(tamanho));
        }
        return new common_1.StreamableFile(stream);
    }
    async zip(id, res) {
        const arquivo = await this.exp.montarZip(id);
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader('Content-Disposition', 'attachment; filename="pacote-video.zip"');
        res.on('close', () => arquivo.abort());
        arquivo.on('error', (erro) => {
            // Nunca devolver HTTP 200 com ZIP truncado: se possível, derruba a conexão.
            res.destroy(erro);
        });
        arquivo.pipe(res);
    }
};
exports.ExportController = ExportController;
__decorate([
    (0, common_1.Get)('export'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ExportController.prototype, "status", null);
__decorate([
    (0, common_1.Post)('render'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ExportController.prototype, "render", null);
__decorate([
    (0, common_1.Get)('export/mp4'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('download')),
    __param(2, (0, common_1.Headers)('range')),
    __param(3, (0, common_1.Res)({ passthrough: true })),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], ExportController.prototype, "mp4", null);
__decorate([
    (0, common_1.Get)('export/zip'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ExportController.prototype, "zip", null);
exports.ExportController = ExportController = __decorate([
    (0, swagger_1.ApiTags)('exportação'),
    (0, common_1.Controller)('projects/:id'),
    __metadata("design:paramtypes", [export_service_1.ExportService])
], ExportController);
