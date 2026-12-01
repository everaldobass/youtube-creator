import { PrismaClient } from '@prisma/client';
import { randomBytes, scrypt as scryptCb } from 'node:crypto';
import { promisify } from 'node:util';

const prisma = new PrismaClient();
const scrypt = promisify(scryptCb) as (
  senha: string,
  salt: Buffer,
  keylen: number,
  opcoes: { N: number; r: number; p: number },
) => Promise<Buffer>;

/** Mesmo formato de `apps/api/src/auth/senha.ts` (não importa o app no seed). */
async function hashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scrypt(senha, salt, 64, { N: 16384, r: 8, p: 1 });
  return ['scrypt', 16384, 8, 1, salt.toString('base64'), hash.toString('base64')].join('$');
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const senha = process.env.ADMIN_PASSWORD;

  if (email && senha) {
    const senhaHash = await hashSenha(senha);
    const user = await prisma.user.upsert({
      where: { email },
      update: { senhaHash, papel: 'admin', ativo: true },
      create: { email, nome: 'Administrador', senhaHash, papel: 'admin' },
    });
    console.log(`Administrador pronto: ${user.email}`);
    return;
  }

  // Sem ADMIN_*: garante a conta legada sem senha. O primeiro cadastro na tela
  // "Criar conta" herda essa conta (e os projetos existentes) e vira admin.
  const legado = await prisma.user.upsert({
    where: { email: 'local@youtube-creator.app' },
    update: {},
    create: { email: 'local@youtube-creator.app', nome: 'Usuário local' },
  });
  console.log(
    legado.senhaHash
      ? `Usuário local pronto (${legado.email}); já tem senha definida.`
      : 'Usuário local pronto. Use "Criar conta" para definir e-mail e senha do administrador.',
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
