import {
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ExportService } from './export.service';

/** Nome de arquivo seguro para cabeçalhos HTTP (ASCII + RFC 5987). */
function nomeSeguro(nome: string): { ascii: string; utf8: string } {
  const ascii = nome.normalize('NFD').replace(/[^\x20-\x7E]/g, '').replace(/["\\]/g, '') || 'video.mp4';
  return { ascii, utf8: encodeURIComponent(nome) };
}

@ApiTags('exportação')
@Controller('projects/:id')
export class ExportController {
  constructor(private readonly exp: ExportService) {}

  @Get('export')
  status(@Param('id') id: string) {
    return this.exp.status(id);
  }

  @Post('render')
  render(@Param('id') id: string) {
    return this.exp.render(id);
  }

  /**
   * Entrega o MP4 em streaming, com suporte a Range (o navegador consegue
   * buscar qualquer ponto do vídeo sem baixar tudo).
   */
  @Get('export/mp4')
  async mp4(
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Headers('range') range: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { stream, tamanho, nome, inicio, fim, parcial } = await this.exp.mp4(id, range);
    const { ascii, utf8 } = nomeSeguro(nome);
    const disposicao = download === '1' ? 'attachment' : 'inline';

    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `${disposicao}; filename="${ascii}"; filename*=UTF-8''${utf8}`);
    res.setHeader('Cache-Control', 'private, no-store');

    if (parcial) {
      res.status(206);
      res.setHeader('Content-Range', `bytes ${inicio}-${fim}/${tamanho}`);
      res.setHeader('Content-Length', String(fim - inicio + 1));
    } else {
      res.setHeader('Content-Length', String(tamanho));
    }
    return new StreamableFile(stream);
  }

  @Get('export/zip')
  async zip(@Param('id') id: string, @Res() res: Response) {
    const arquivo = await this.exp.montarZip(id);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="pacote-video.zip"');
    res.on('close', () => arquivo.abort());
    arquivo.on('error', (erro) => {
      // Nunca devolver HTTP 200 com ZIP truncado: se possível, derruba a conexão.
      res.destroy(erro);
    });
    arquivo.pipe(res);
  }
}
