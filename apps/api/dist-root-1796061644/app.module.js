"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const prisma_module_1 = require("./prisma/prisma.module");
const auth_module_1 = require("./auth/auth.module");
const storage_module_1 = require("./storage/storage.module");
const health_controller_1 = require("./health/health.controller");
const projects_module_1 = require("./projects/projects.module");
const ai_module_1 = require("./ai/ai.module");
const titles_module_1 = require("./titles/titles.module");
const scenes_module_1 = require("./scenes/scenes.module");
const jobs_module_1 = require("./jobs/jobs.module");
const media_module_1 = require("./media/media.module");
const narration_module_1 = require("./narration/narration.module");
const images_module_1 = require("./images/images.module");
const tags_module_1 = require("./tags/tags.module");
const thumbnails_module_1 = require("./thumbnails/thumbnails.module");
const description_module_1 = require("./description/description.module");
const export_module_1 = require("./export/export.module");
const music_module_1 = require("./music/music.module");
const editorial_module_1 = require("./editorial/editorial.module");
const visual_assets_module_1 = require("./visual/visual-assets.module");
const quality_module_1 = require("./quality/quality.module");
const settings_module_1 = require("./settings/settings.module");
const import_module_1 = require("./import/import.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({ isGlobal: true }),
            prisma_module_1.PrismaModule,
            auth_module_1.AuthModule,
            storage_module_1.StorageModule,
            projects_module_1.ProjectsModule,
            ai_module_1.AiModule,
            titles_module_1.TitlesModule,
            scenes_module_1.ScenesModule,
            jobs_module_1.JobsModule,
            media_module_1.MediaModule,
            narration_module_1.NarrationModule,
            images_module_1.ImagesModule,
            tags_module_1.TagsModule,
            thumbnails_module_1.ThumbnailsModule,
            description_module_1.DescriptionModule,
            export_module_1.ExportModule,
            music_module_1.MusicModule,
            editorial_module_1.EditorialModule,
            visual_assets_module_1.VisualAssetsModule,
            quality_module_1.QualityModule,
            settings_module_1.SettingsModule,
            import_module_1.ImportModule,
        ],
        controllers: [health_controller_1.HealthController],
    })
], AppModule);
