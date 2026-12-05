"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const app_module_1 = require("./app.module");
const all_exceptions_filter_1 = require("./common/all-exceptions.filter");
const security_headers_1 = require("./common/security-headers");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    const log = new common_1.Logger('Bootstrap');
    // Uploads vão em base64: imagens até ~10 MB e músicas até ~30 MB.
    app.useBodyParser('json', { limit: '45mb' });
    app.use(security_headers_1.securityHeaders);
    app.useGlobalFilters(new all_exceptions_filter_1.AllExceptionsFilter());
    app.set('trust proxy', 1);
    const origens = (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
        .split(',')
        .map((o) => o.trim().replace(/\/$/, ''))
        .filter(Boolean);
    const emDev = process.env.NODE_ENV !== 'production';
    // Em desenvolvimento aceita também 127.0.0.1/[::1] em qualquer porta: abrir o
    // web por outro hostname local não pode virar "API fora do ar" no navegador.
    const loopback = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;
    app.enableCors({
        origin: (origem, permitir) => {
            if (!origem)
                return permitir(null, true); // curl, SSR, same-origin
            if (origens.includes(origem) || (emDev && loopback.test(origem))) {
                return permitir(null, true);
            }
            return permitir(null, false);
        },
        credentials: true,
    });
    // Swagger só fora de produção (não expõe a superfície da API em produção).
    if (process.env.NODE_ENV !== 'production') {
        const doc = new swagger_1.DocumentBuilder()
            .setTitle('Criador de Vídeos YouTube')
            .setVersion('0.2.0')
            .build();
        swagger_1.SwaggerModule.setup('docs', app, swagger_1.SwaggerModule.createDocument(app, doc));
    }
    const porta = Number(process.env.PORT ?? 3001);
    // Por padrão escuta só em loopback; use HOST=0.0.0.0 para expor (Docker/proxy).
    const host = process.env.HOST ?? '127.0.0.1';
    await app.listen(porta, host);
    log.log(`API em http://${host}:${porta}${process.env.NODE_ENV === 'production' ? '' : ' (Swagger em /docs)'}`);
}
bootstrap();
