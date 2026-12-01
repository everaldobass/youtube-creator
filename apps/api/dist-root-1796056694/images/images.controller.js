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
exports.ImagesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@yt/shared");
const zod_validation_pipe_1 = require("../projects/zod-validation.pipe");
const images_service_1 = require("./images.service");
let ImagesController = class ImagesController {
    images;
    constructor(images) {
        this.images = images;
    }
    get(id) {
        return this.images.response(id);
    }
    async prompts(id, req) {
        // Link público (fora do localhost) quando configurado; senão, o host da requisição.
        const base = (process.env.PUBLIC_API_URL ?? `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
        const { nome, markdown } = await this.images.promptsMarkdown(id, base);
        return new common_1.StreamableFile(Buffer.from(markdown, 'utf8'), {
            type: 'text/markdown; charset=utf-8',
            disposition: `attachment; filename="${nome}"`,
        });
    }
    async promptImg(id) {
        const { nome, markdown } = await this.images.promptImgMarkdown(id);
        return new common_1.StreamableFile(Buffer.from(markdown, 'utf8'), {
            type: 'text/markdown; charset=utf-8',
            disposition: `attachment; filename="${nome}"`,
        });
    }
    verify(id) {
        return this.images.verify(id);
    }
    style(id, body) {
        return this.images.updateStyle(id, body.estiloVisual);
    }
    generate(id, todas) {
        return this.images.generateAll(id, todas === '1');
    }
    approve(id) {
        return this.images.approve(id);
    }
    scene(sceneId) {
        return this.images.generateScene(sceneId);
    }
    upload(sceneId, body) {
        return this.images.upload(sceneId, body);
    }
    async image(sceneId) {
        const { data, mime } = await this.images.imagem(sceneId);
        return new common_1.StreamableFile(data, { type: mime });
    }
};
exports.ImagesController = ImagesController;
__decorate([
    (0, common_1.Get)('projects/:id/images'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ImagesController.prototype, "get", null);
__decorate([
    (0, common_1.Get)('projects/:id/images/prompts.md'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ImagesController.prototype, "prompts", null);
__decorate([
    (0, common_1.Get)('projects/:id/images/prompt-criar-img.md'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ImagesController.prototype, "promptImg", null);
__decorate([
    (0, common_1.Post)('projects/:id/images/verify'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ImagesController.prototype, "verify", null);
__decorate([
    (0, common_1.Patch)('projects/:id/style'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.styleSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ImagesController.prototype, "style", null);
__decorate([
    (0, common_1.Post)('projects/:id/images/generate'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('todas')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], ImagesController.prototype, "generate", null);
__decorate([
    (0, common_1.Post)('projects/:id/images/approve'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ImagesController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)('scenes/:sceneId/image'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ImagesController.prototype, "scene", null);
__decorate([
    (0, common_1.Post)('scenes/:sceneId/image/upload'),
    __param(0, (0, common_1.Param)('sceneId')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.uploadImageSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ImagesController.prototype, "upload", null);
__decorate([
    (0, common_1.Get)('scenes/:sceneId/image'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ImagesController.prototype, "image", null);
exports.ImagesController = ImagesController = __decorate([
    (0, swagger_1.ApiTags)('imagens'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [images_service_1.ImagesService])
], ImagesController);
