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
exports.ImportController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const swagger_1 = require("@nestjs/swagger");
const fs_1 = require("fs");
const os_1 = require("os");
const path_1 = require("path");
const shared_1 = require("@yt/shared");
const import_service_1 = require("./import.service");
const import_upload_filter_1 = require("./import-upload.filter");
const maxMb = () => {
    const valor = Number(process.env.IMPORT_MAX_MB);
    return Number.isFinite(valor) && valor > 0 ? valor : shared_1.IMPORT_MAX_MB_PADRAO;
};
const opcoesUpload = () => ({
    dest: (0, path_1.join)((0, os_1.tmpdir)(), 'youstudio-import'),
    limits: { fileSize: maxMb() * 1024 * 1024, files: 1 },
});
let ImportController = class ImportController {
    importacao;
    constructor(importacao) {
        this.importacao = importacao;
    }
    async preview(arquivo) {
        if (!arquivo)
            throw new common_1.BadRequestException('Envie o arquivo .zip do projeto.');
        try {
            return await this.importacao.preview(arquivo.path, arquivo.originalname, arquivo.size);
        }
        finally {
            await fs_1.promises.unlink(arquivo.path).catch(() => undefined);
        }
    }
    async importar(arquivo) {
        if (!arquivo)
            throw new common_1.BadRequestException('Envie o arquivo .zip do projeto.');
        try {
            return await this.importacao.importar(arquivo.path, arquivo.originalname, arquivo.size);
        }
        finally {
            await fs_1.promises.unlink(arquivo.path).catch(() => undefined);
        }
    }
};
exports.ImportController = ImportController;
__decorate([
    (0, common_1.Post)('import/preview'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('arquivo', opcoesUpload())),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ImportController.prototype, "preview", null);
__decorate([
    (0, common_1.Post)('import'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('arquivo', opcoesUpload())),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ImportController.prototype, "importar", null);
exports.ImportController = ImportController = __decorate([
    (0, swagger_1.ApiTags)('importação'),
    (0, common_1.Controller)('projects'),
    (0, common_1.UseFilters)(import_upload_filter_1.ImportUploadFilter),
    __metadata("design:paramtypes", [import_service_1.ImportService])
], ImportController);
