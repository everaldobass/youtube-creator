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
exports.NarrationController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const narration_service_1 = require("./narration.service");
let NarrationController = class NarrationController {
    narration;
    constructor(narration) {
        this.narration = narration;
    }
    get(id) {
        return this.narration.response(id);
    }
    generate(id, todas) {
        return this.narration.generateAll(id, todas === '1');
    }
    approve(id) {
        return this.narration.approve(id);
    }
    async sample(id) {
        return new common_1.StreamableFile(await this.narration.sample(id), { type: 'audio/wav' });
    }
    scene(sceneId) {
        return this.narration.generateScene(sceneId);
    }
    approveScene(sceneId) {
        return this.narration.aprovarCena(sceneId);
    }
    async audio(sceneId) {
        return new common_1.StreamableFile(await this.narration.audio(sceneId), { type: 'audio/wav' });
    }
    versions(sceneId) {
        return this.narration.versoes(sceneId);
    }
    async audioVersion(sceneId, versaoId) {
        return new common_1.StreamableFile(await this.narration.audioDaVersao(sceneId, versaoId), {
            type: 'audio/wav',
        });
    }
    useVersion(sceneId, versaoId) {
        return this.narration.usarVersao(sceneId, versaoId);
    }
};
exports.NarrationController = NarrationController;
__decorate([
    (0, common_1.Get)('projects/:id/narration'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NarrationController.prototype, "get", null);
__decorate([
    (0, common_1.Post)('projects/:id/narration/generate'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('todas')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], NarrationController.prototype, "generate", null);
__decorate([
    (0, common_1.Post)('projects/:id/narration/approve'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NarrationController.prototype, "approve", null);
__decorate([
    (0, common_1.Post)('projects/:id/narration/sample'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NarrationController.prototype, "sample", null);
__decorate([
    (0, common_1.Post)('scenes/:sceneId/narration'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NarrationController.prototype, "scene", null);
__decorate([
    (0, common_1.Post)('scenes/:sceneId/narration/approve'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NarrationController.prototype, "approveScene", null);
__decorate([
    (0, common_1.Get)('scenes/:sceneId/audio'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NarrationController.prototype, "audio", null);
__decorate([
    (0, common_1.Get)('scenes/:sceneId/audio/versions'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], NarrationController.prototype, "versions", null);
__decorate([
    (0, common_1.Get)('scenes/:sceneId/audio/versions/:versaoId'),
    __param(0, (0, common_1.Param)('sceneId')),
    __param(1, (0, common_1.Param)('versaoId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], NarrationController.prototype, "audioVersion", null);
__decorate([
    (0, common_1.Post)('scenes/:sceneId/audio/versions/:versaoId/use'),
    __param(0, (0, common_1.Param)('sceneId')),
    __param(1, (0, common_1.Param)('versaoId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], NarrationController.prototype, "useVersion", null);
exports.NarrationController = NarrationController = __decorate([
    (0, swagger_1.ApiTags)('narração'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [narration_service_1.NarrationService])
], NarrationController);
