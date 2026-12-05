import type { UsuariosListaDto } from '@yt/shared';
import { Usuarios } from '@/components/usuarios';
import { Alert } from '@/components/ui/alert';
import { api } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Busca na API antes de renderizar: a tela já nasce com os dados. */
async function carregar(): Promise<{ inicial: UsuariosListaDto | null; erro: string }> {
  try {
    return { inicial: await api.listUsers(), erro: '' };
  } catch (e) {
    return {
      inicial: null,
      erro: e instanceof Error ? e.message : 'Não foi possível carregar os usuários.',
    };
  }
}

export default async function UsuariosPage() {
  const usuario = await api.meOuNull();

  // A API já exige administrador; aqui a tela apenas avisa em vez de quebrar.
  if (usuario?.papel !== 'admin') {
    return (
      <main
        id="conteudo"
        className="mx-auto w-full max-w-[1320px] px-4 pb-16 pt-8 sm:px-6 lg:px-8"
      >
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2rem]">
          Usuários
        </h1>
        <Alert
          variant="error"
          className="mt-6"
          title="Acesso restrito"
          description="Esta área é exclusiva de administradores."
        />
      </main>
    );
  }

  const [{ inicial, erro }] = await Promise.all([carregar()]);

  return (
    <main
      id="conteudo"
      className="mx-auto w-full max-w-[1320px] px-4 pb-16 pt-8 sm:px-6 lg:px-8"
    >
      <header className="max-w-[68ch]">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2rem]">
          Usuários
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Crie contas, defina quem é administrador e controle o acesso. Trocar a senha, o papel ou
          desativar uma conta encerra as sessões abertas dela.
        </p>
      </header>
      <Usuarios inicial={inicial} erroInicial={erro} usuarioAtualId={usuario.id} />
    </main>
  );
}
