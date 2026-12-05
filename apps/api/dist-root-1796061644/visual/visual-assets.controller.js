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
exports.VisualAssetsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@yt/shared");
const zod_validation_pipe_1 = require("../projects/zod-validation.pipe");
const visual_assets_service_1 = require("./visual-assets.service");
let VisualAssetsController = class VisualAssetsController {
    visual;
    constructor(visual) {
        this.visual = visual;
    }
    list(id) {
        return this.visual.response(id);
    }
    create(id, body) {
        return this.visual.create(id, body);
    }
    update(assetId, body) {
        return this.visual.update(assetId, body);
    }
    regenerate(assetId) {
        return this.visual.regenerate(assetId);
    }
    upload(assetId, body) {
        return this.visual.upload(assetId, body.base64, body.mime);
    }
    remove(assetId) {
        return this.visual.remove(assetId);
    }
    async image(assetId) {
        const { data, mime } = await this.visual.imagem(assetId);
        return new common_1.StreamableFile(data, { type: mime });
    }
};
exports.VisualAssetsController = VisualAssetsController;
__decorate([
    (0, common_1.Get)('projects/:id/visual'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], VisualAssetsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('projects/:id/visual'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.createVisualAssetSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], VisualAssetsController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)('visual/:assetId'),
    __param(0, (0, common_1.Param)('assetId')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.updateVisualAssetSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], VisualAssetsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)('visual/:assetId/regenerate'),
    __param(0, (0, common_1.Param)('assetId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], VisualAssetsController.prototype, "regenerate", null);
__decorate([
    (0, common_1.Post)('visual/:assetId/upload'),
    __param(0, (0, common_1.Param)('assetId')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.uploadImageSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], VisualAssetsController.prototype, "upload", null);
__decorate([
    (0, common_1.Delete)('visual/:assetId'),
    __param(0, (0, common_1.Param)('assetId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], VisualAssetsController.prototype, "remove", null);
__decorate([
    (0, common_1.Get)('visual/:assetId/image'),
    __param(0, (0, common_1.Param)('assetId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], VisualAssetsController.prototype, "image", null);
exports.VisualAssetsController = VisualAssetsController = __decorate([
    (0, swagger_1.ApiTags)('elementos visuais'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [visual_assets_service_1.VisualAssetsService])
], VisualAssetsController);
