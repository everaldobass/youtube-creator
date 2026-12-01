import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { exigirUsuario } from '../auth/request-context';

/** E-mail do usuário antigo do MVP (sem senha), herdado pela primeira conta criada. */
export const LOCAL_USER_EMAIL = 'local@youtube-creator.app';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await this.$connect();
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Id do usuário autenticado da requisição atual. Lança 401 se a sessão não
   * existir — nunca usa um usuário fixo compartilhado por todos.
   */
  usuarioAtualId(): string {
    return exigirUsuario().id;
  }
}
