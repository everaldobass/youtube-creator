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
exports.TitlesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@yt/shared");
const zod_validation_pipe_1 = require("../projects/zod-validation.pipe");
const titles_service_1 = require("./titles.service");
let TitlesController = class TitlesController {
    titles;
    constructor(titles) {
        this.titles = titles;
    }
    list(id) {
        return this.titles.list(id);
    }
    generate(id) {
        return this.titles.generate(id);
    }
    update(titleId, body) {
        return this.titles.update(titleId, body.texto);
    }
    /** Usa o título/ideia da etapa 1, sem gerar alternativas por IA. */
    usarIdeia(id) {
        return this.titles.usarIdeia(id);
    }
    select(id, titleId) {
        return this.titles.select(id, titleId);
    }
};
exports.TitlesController = TitlesController;
__decorate([
    (0, common_1.Get)('projects/:id/titles'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], TitlesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('projects/:id/titles/generate'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], TitlesController.prototype, "generate", null);
__decorate([
    (0, common_1.Patch)('titles/:titleId'),
    __param(0, (0, common_1.Param)('titleId')),
    __param(1, (0, common_1.Body)(new zod_validation_pipe_1.ZodValidationPipe(shared_1.updateTitleSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], TitlesController.prototype, "update", null);
__decorate([
    (0, common_1.Post)('projects/:id/titles/use-ideia'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], TitlesController.prototype, "usarIdeia", null);
__decorate([
    (0, common_1.Post)('projects/:id/titles/:titleId/select'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Param)('titleId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], TitlesController.prototype, "select", null);
exports.TitlesController = TitlesController = __decorate([
    (0, swagger_1.ApiTags)('títulos'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [titles_service_1.TitlesService])
], TitlesController);
