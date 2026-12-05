"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.StorageModule = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const local_storage_driver_1 = require("./local-storage.driver");
const supabase_storage_driver_1 = require("./supabase-storage.driver");
const storage_service_1 = require("./storage.service");
let StorageModule = class StorageModule {
};
exports.StorageModule = StorageModule;
exports.StorageModule = StorageModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        providers: [
            {
                provide: storage_service_1.STORAGE_DRIVER,
                inject: [config_1.ConfigService],
                useFactory: (config) => {
                    const driver = config.get('STORAGE_DRIVER') ?? 'local';
                    if (driver === 'local') {
                        return new local_storage_driver_1.LocalStorageDriver(config.get('STORAGE_LOCAL_DIR') ?? '../../storage');
                    }
                    if (driver === 'supabase') {
                        const url = config.get('SUPABASE_URL') ?? '';
                        const serviceRoleKey = config.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
                        if (!url || !serviceRoleKey) {
                            throw new Error('STORAGE_DRIVER=supabase exige SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no apps/api/.env');
                        }
                        return new supabase_storage_driver_1.SupabaseStorageDriver({
                            url,
                            serviceRoleKey,
                            bucket: config.get('SUPABASE_STORAGE_BUCKET') ?? 'ytc',
                        });
                    }
                    throw new Error(`STORAGE_DRIVER "${driver}" desconhecido (use "local" ou "supabase")`);
                },
            },
        ],
        exports: [storage_service_1.STORAGE_DRIVER],
    })
], StorageModule);
