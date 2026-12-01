import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { securityHeaders } from './common/security-headers';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const log = new Logger('Bootstrap');

  // Uploads vão em base64: imagens até ~10 MB e músicas até ~30 MB.
  app.useBodyParser('json', { limit: '45mb' });
  app.use(securityHeaders);
  app.useGlobalFilters(new AllExceptionsFilter());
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
      if (!origem) return permitir(null, true); // curl, SSR, same-origin
      if (origens.includes(origem) || (emDev && loopback.test(origem))) {
        return permitir(null, true);
      }
      return permitir(null, false);
    },
    credentials: true,
  });

  // Swagger só fora de produção (não expõe a superfície da API em produção).
  if (process.env.NODE_ENV !== 'production') {
    const doc = new DocumentBuilder()
      .setTitle('Criador de Vídeos YouTube')
      .setVersion('0.2.0')
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  }

  const porta = Number(process.env.PORT ?? 3001);
  // Por padrão escuta só em loopback; use HOST=0.0.0.0 para expor (Docker/proxy).
  const host = process.env.HOST ?? '127.0.0.1';
  await app.listen(porta, host);
  log.log(`API em http://${host}:${porta}${process.env.NODE_ENV === 'production' ? '' : ' (Swagger em /docs)'}`);
}
bootstrap();
