import type { PlaylistDto } from '@yt/shared';
import { Playlists } from '@/components/playlists';
import { api } from '@/lib/api';

export const dynamic = 'force-dynamic';

/** Busca na API antes de renderizar: a tela já nasce com os dados. */
async function carregar(): Promise<{ inicial: PlaylistDto[] | null; erro: string }> {
  try {
    return { inicial: await api.listPlaylists(), erro: '' };
  } catch (e) {
    return {
      inicial: null,
      erro: e instanceof Error ? e.message : 'Não foi possível carregar as playlists.',
    };
  }
}

export default async function PlaylistsPage() {
  const { inicial, erro } = await carregar();

  return (
    <main
      id="conteudo"
      className="mx-auto w-full max-w-[1320px] px-4 pb-16 pt-8 sm:px-6 lg:px-8"
    >
      <header className="max-w-[68ch]">
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.025em] sm:text-[2rem]">
          Playlists
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Agrupe seus vídeos por tema, série ou canal. Depois escolha a playlist na etapa 1 de cada
          vídeo: a tela “Meus vídeos” passa a mostrar os grupos com o nome da playlist.
        </p>
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Exemplo: <strong className="text-foreground/80">Cultura Popular</strong> ·{' '}
          <strong className="text-foreground/80">O Protagonista</strong> ·{' '}
          <strong className="text-foreground/80">Fortnua</strong>
        </p>
      </header>
      <Playlists inicial={inicial} erroInicial={erro} />
    </main>
  );
}
