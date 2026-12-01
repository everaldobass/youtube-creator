"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("reflect-metadata");
const core_1 = require("@nestjs/core");
const swagger_1 = require("@nestjs/swagger");
const app_module_1 = require("./app.module");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    // Uploads vão em base64: imagens até ~10 MB e músicas até ~30 MB.
    app.useBodyParser('json', { limit: '45mb' });
    app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000' });
    const doc = new swagger_1.DocumentBuilder()
        .setTitle('Criador de Vídeos YouTube')
        .setVersion('0.1.0')
        .build();
    swagger_1.SwaggerModule.setup('docs', app, swagger_1.SwaggerModule.createDocument(app, doc));
    const port = Number(process.env.PORT ?? 3001);
    await app.listen(port);
    console.log(`API em http://localhost:${port} (Swagger em /docs)`);
}
bootstrap();
