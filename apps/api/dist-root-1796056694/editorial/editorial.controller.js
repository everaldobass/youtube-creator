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
exports.EditorialController = void 0;
const common_1 = require("@nestjs/common");
const editorial_service_1 = require("./editorial.service");
let EditorialController = class EditorialController {
    editorial;
    constructor(editorial) {
        this.editorial = editorial;
    }
    status(id) {
        return this.editorial.response(id);
    }
    review(id) {
        return this.editorial.review(id);
    }
    accept(issueId) {
        return this.editorial.accept(issueId);
    }
    reject(issueId) {
        return this.editorial.reject(issueId);
    }
};
exports.EditorialController = EditorialController;
__decorate([
    (0, common_1.Get)('projects/:id/editorial'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], EditorialController.prototype, "status", null);
__decorate([
    (0, common_1.Post)('projects/:id/editorial/review'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], EditorialController.prototype, "review", null);
__decorate([
    (0, common_1.Post)('editorial/issues/:issueId/accept'),
    __param(0, (0, common_1.Param)('issueId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], EditorialController.prototype, "accept", null);
__decorate([
    (0, common_1.Post)('editorial/issues/:issueId/reject'),
    __param(0, (0, common_1.Param)('issueId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], EditorialController.prototype, "reject", null);
exports.EditorialController = EditorialController = __decorate([
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [editorial_service_1.EditorialService])
], EditorialController);
