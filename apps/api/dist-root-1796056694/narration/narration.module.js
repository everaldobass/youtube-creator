"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NarrationModule = void 0;
const common_1 = require("@nestjs/common");
const projects_module_1 = require("../projects/projects.module");
const narration_controller_1 = require("./narration.controller");
const narration_service_1 = require("./narration.service");
let NarrationModule = class NarrationModule {
};
exports.NarrationModule = NarrationModule;
exports.NarrationModule = NarrationModule = __decorate([
    (0, common_1.Module)({ imports: [projects_module_1.ProjectsModule], controllers: [narration_controller_1.NarrationController], providers: [narration_service_1.NarrationService] })
], NarrationModule);
