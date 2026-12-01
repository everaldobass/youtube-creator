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
exports.ThumbnailsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@yt/shared");
const zod_validation_pipe_1 = require("../projects/zod-validation.pipe");
const thumbnails_service_1 = require("./thumbnails.service");
let ThumbnailsController = class ThumbnailsController {
    thumbs;
    constructor(thumbs) {
        this.thumbs = thumbs;
    }
    list(id) {
        return this.thumbs.response(id);
    }
    generate(id) {
        return this.thumbs.generateAll(id);
    }
    update(thumbId, body) {
        return this.thumbs.updateText(thumbId, body.textoNaImagem);
    }
    select(thumbId) {
        return this.thumbs.select(thumbId);
    }
    regenerate(thumbId) {
        return this.thumbs.regenerate(thumbId);
    }
    upload(thumbId, body) {
        return this.thumbs.upload(thumbId, body);
    }
    async image(thumbId, download) {
        const { data, variacao } = await this.thumbs.imagem(thumbId);
        return new common_1.StreamableFile(data, {
            type: 'image/jpeg',
            disposition: download === '1' ? `attachment; filename="thumbnail-${variacao}.jpg"` : undefined,
        });
    }
};
exports.ThumbnailsController = ThumbnailsController;
__decorate([
    (0, common_1.Get)('projects/:id/thumbnails'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ThumbnailsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('projects/:id/thumbnails/generate'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ThumbnailsController.prototype, "generate", null);
__decorate([
    (0, common_1.Patch)('thumbnails/:thumbId'),
    __param(0, (0, common_1.Param)('thumbId')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.updateThumbSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ThumbnailsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)('thumbnails/:thumbId/select'),
    __param(0, (0, common_1.Param)('thumbId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ThumbnailsController.prototype, "select", null);
__decorate([
    (0, common_1.Post)('thumbnails/:thumbId/regenerate'),
    __param(0, (0, common_1.Param)('thumbId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ThumbnailsController.prototype, "regenerate", null);
__decorate([
    (0, common_1.Post)('thumbnails/:thumbId/image/upload'),
    __param(0, (0, common_1.Param)('thumbId')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.uploadImageSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ThumbnailsController.prototype, "upload", null);
__decorate([
    (0, common_1.Get)('thumbnails/:thumbId/image'),
    __param(0, (0, common_1.Param)('thumbId')),
    __param(1, (0, common_1.Query)('download')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], ThumbnailsController.prototype, "image", null);
exports.ThumbnailsController = ThumbnailsController = __decorate([
    (0, swagger_1.ApiTags)('thumbnails'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [thumbnails_service_1.ThumbnailsService])
], ThumbnailsController);
