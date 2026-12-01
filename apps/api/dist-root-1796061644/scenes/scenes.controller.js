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
exports.ScenesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@yt/shared");
const zod_validation_pipe_1 = require("../projects/zod-validation.pipe");
const scenes_service_1 = require("./scenes.service");
let ScenesController = class ScenesController {
    scenes;
    constructor(scenes) {
        this.scenes = scenes;
    }
    list(id) {
        return this.scenes.list(id);
    }
    generate(id) {
        return this.scenes.generate(id);
    }
    /** Baixa o roteiro em Markdown (texto, direção visual e referências). */
    async scriptMarkdown(id) {
        const { nome, markdown } = await this.scenes.roteiroMarkdown(id);
        return new common_1.StreamableFile(Buffer.from(markdown, 'utf8'), {
            type: 'text/markdown; charset=utf-8',
            disposition: `attachment; filename="${nome}"`,
            length: Buffer.byteLength(markdown, 'utf8'),
        });
    }
    /** Prompt em Markdown para gerar o roteiro numa IA externa e importar de volta. */
    prompt(id) {
        return this.scenes.promptExterno(id);
    }
    /** Importa um roteiro em Markdown escrito fora do app (substitui as cenas). */
    importar(id, body) {
        return this.scenes.importar(id, body.markdown);
    }
    add(id, body) {
        return this.scenes.add(id, body.depoisDaCena);
    }
    reorder(id, body) {
        return this.scenes.reorder(id, body.ids);
    }
    update(sceneId, body) {
        return this.scenes.update(sceneId, body);
    }
    remove(sceneId) {
        return this.scenes.remove(sceneId);
    }
    regenerate(sceneId) {
        return this.scenes.regenerate(sceneId);
    }
};
exports.ScenesController = ScenesController;
__decorate([
    (0, common_1.Get)('projects/:id/scenes'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('projects/:id/script/generate'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "generate", null);
__decorate([
    (0, common_1.Get)('projects/:id/script.md'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ScenesController.prototype, "scriptMarkdown", null);
__decorate([
    (0, common_1.Get)('projects/:id/script/prompt'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "prompt", null);
__decorate([
    (0, common_1.Post)('projects/:id/script/import'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.importRoteiroSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "importar", null);
__decorate([
    (0, common_1.Post)('projects/:id/scenes'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.addSceneSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "add", null);
__decorate([
    (0, common_1.Post)('projects/:id/scenes/reorder'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.reorderScenesSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "reorder", null);
__decorate([
    (0, common_1.Patch)('scenes/:sceneId'),
    __param(0, (0, common_1.Param)('sceneId')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.updateSceneSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)('scenes/:sceneId'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "remove", null);
__decorate([
    (0, common_1.Post)('scenes/:sceneId/regenerate'),
    __param(0, (0, common_1.Param)('sceneId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ScenesController.prototype, "regenerate", null);
exports.ScenesController = ScenesController = __decorate([
    (0, swagger_1.ApiTags)('roteiro'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [scenes_service_1.ScenesService])
], ScenesController);
