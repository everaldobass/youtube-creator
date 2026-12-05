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
exports.JobsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const jobs_service_1 = require("./jobs.service");
const projects_service_1 = require("../projects/projects.service");
let JobsController = class JobsController {
    jobs;
    projects;
    constructor(jobs, projects) {
        this.jobs = jobs;
        this.projects = projects;
    }
    async list(id) {
        await this.projects.get(id);
        return this.jobs.listar(id);
    }
    /** O job pode ser de outro projeto: valida que ele pertence ao usuário logado. */
    async retry(jobId) {
        const job = await this.jobs.buscar(jobId);
        await this.projects.get(job.projectId);
        return this.jobs.retry(jobId);
    }
};
exports.JobsController = JobsController;
__decorate([
    (0, common_1.Get)('projects/:id/jobs'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], JobsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('jobs/:jobId/retry'),
    __param(0, (0, common_1.Param)('jobId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], JobsController.prototype, "retry", null);
exports.JobsController = JobsController = __decorate([
    (0, swagger_1.ApiTags)('jobs'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [jobs_service_1.JobsService,
        projects_service_1.ProjectsService])
], JobsController);
