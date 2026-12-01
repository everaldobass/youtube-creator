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
exports.QualityController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const quality_service_1 = require("./quality.service");
let QualityController = class QualityController {
    quality;
    constructor(quality) {
        this.quality = quality;
    }
    audio(id) {
        return this.quality.analisarAudio(id);
    }
    async preview(id, segundos) {
        const segundosNum = segundos ? Number(segundos) : 60;
        return new common_1.StreamableFile(await this.quality.previaMixagem(id, Number.isFinite(segundosNum) ? segundosNum : 60), { type: 'audio/mpeg' });
    }
    captions(id) {
        return this.quality.analisarLegendas(id);
    }
    review(id) {
        return this.quality.revisaoFinal(id);
    }
};
exports.QualityController = QualityController;
__decorate([
    (0, common_1.Get)('projects/:id/quality/audio'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], QualityController.prototype, "audio", null);
__decorate([
    (0, common_1.Get)('projects/:id/quality/audio/preview'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('segundos')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", Promise)
], QualityController.prototype, "preview", null);
__decorate([
    (0, common_1.Get)('projects/:id/quality/captions'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], QualityController.prototype, "captions", null);
__decorate([
    (0, common_1.Get)('projects/:id/quality/review'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], QualityController.prototype, "review", null);
exports.QualityController = QualityController = __decorate([
    (0, swagger_1.ApiTags)('qualidade'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [quality_service_1.QualityService])
], QualityController);
