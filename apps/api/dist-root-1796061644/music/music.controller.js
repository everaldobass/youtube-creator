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
exports.MusicController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@yt/shared");
const zod_validation_pipe_1 = require("../projects/zod-validation.pipe");
const music_service_1 = require("./music.service");
let MusicController = class MusicController {
    music;
    constructor(music) {
        this.music = music;
    }
    get(id) {
        return this.music.response(id);
    }
    /** Envia um arquivo de música próprio (base64, até 30 MB). */
    upload(id, body) {
        return this.music.upload(id, body);
    }
    /** Copia para o projeto uma música da pasta local `storage/musicas`. */
    library(id, body) {
        return this.music.escolherDaBiblioteca(id, body);
    }
    configure(id, body) {
        return this.music.configurar(id, body);
    }
    async remove(id) {
        await this.music.remover(id);
    }
    /** Prévia da música escolhida, para tocar no navegador. */
    async audio(id) {
        const { data, mime } = await this.music.audio(id);
        return new common_1.StreamableFile(data, { type: mime });
    }
    /** Prévia de uma música da biblioteca antes de escolhê-la. */
    async libraryAudio(arquivo) {
        const { data, mime } = await this.music.audioDaBiblioteca(arquivo ?? '');
        return new common_1.StreamableFile(data, { type: mime });
    }
};
exports.MusicController = MusicController;
__decorate([
    (0, common_1.Get)('projects/:id/music'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], MusicController.prototype, "get", null);
__decorate([
    (0, common_1.Post)('projects/:id/music/upload'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.musicUploadSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], MusicController.prototype, "upload", null);
__decorate([
    (0, common_1.Post)('projects/:id/music/library'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.musicLibrarySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], MusicController.prototype, "library", null);
__decorate([
    (0, common_1.Patch)('projects/:id/music'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.musicConfigSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], MusicController.prototype, "configure", null);
__decorate([
    (0, common_1.Delete)('projects/:id/music'),
    (0, common_1.HttpCode)(204),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], MusicController.prototype, "remove", null);
__decorate([
    (0, common_1.Get)('projects/:id/music/audio'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], MusicController.prototype, "audio", null);
__decorate([
    (0, common_1.Get)('music/library/audio'),
    __param(0, (0, common_1.Query)('arquivo')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], MusicController.prototype, "libraryAudio", null);
exports.MusicController = MusicController = __decorate([
    (0, swagger_1.ApiTags)('música'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [music_service_1.MusicService])
], MusicController);
