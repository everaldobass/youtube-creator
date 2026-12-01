import { Controller, Get } from '@nestjs/common';
import { Publico } from '../auth/decorators';
import { PrismaService } from '../prisma/prisma.service';

@Publico()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { status: 'ok', time: new Date().toISOString() };
  }
}
