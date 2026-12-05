"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaService = exports.LOCAL_USER_EMAIL = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
/** Usuário único do MVP. Com login (Fase 6), o usuário vem da sessão. */
exports.LOCAL_USER_EMAIL = 'local@youtube-creator.app';
let PrismaService = class PrismaService extends client_1.PrismaClient {
    async onModuleInit() {
        await this.$connect();
    }
    async onModuleDestroy() {
        await this.$disconnect();
    }
    async localUserId() {
        const user = await this.user.upsert({
            where: { email: exports.LOCAL_USER_EMAIL },
            update: {},
            create: { email: exports.LOCAL_USER_EMAIL, nome: 'Usuário local' },
        });
        return user.id;
    }
};
exports.PrismaService = PrismaService;
exports.PrismaService = PrismaService = __decorate([
    (0, common_1.Injectable)()
], PrismaService);
