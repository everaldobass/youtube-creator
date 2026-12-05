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
    async mp4(id, download) {
        const { data, nome } = await this.exp.mp4(id);
        return new common_1.StreamableFile(data, {
            type: 'video/mp4',
            disposition: download === '1' ? `attachment; filename="${nome}"` : undefined,
        });
    }
    async zip(id, res) {
        const arquivo = await this.exp.montarZip(id);
        res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="pacote-video.zip"' });
        arquivo.on('error', () => res.end());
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
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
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
