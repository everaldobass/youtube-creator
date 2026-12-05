'use client';

import { useMemo, useState } from 'react';
import { ListVideo, Search, X } from 'lucide-react';
import type { PlaylistDto } from '@yt/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ProjectsGrid, type ProjectCard } from '@/components/projects-grid';

export type { ProjectCard };

/** Texto sem acento e em minúsculas: a busca fica mais tolerante. */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Data de criação em dd/mm/aaaa — é o formato que o usuário digita. */
function dataBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR');
}

/**
 * A busca casa com: título/ideia/tema do vídeo, nome da playlist e data de
 * criação. A data aceita "04/12/2026", "04-12-2026" e "2026-12-04".
 */
function casaComData(iso: string, termo: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const aaaa = String(d.getFullYear());
  const variantes = [
    `${dd}/${mm}/${aaaa}`,
    `${dd}-${mm}-${aaaa}`,
    `${aaaa}-${mm}-${dd}`,
    `${dd}/${mm}`,
    `${aaaa}-${mm}`,
  ];
  return variantes.some((v) => v.includes(termo));
}

interface Grupo {
  id: string;
  nome: string;
  descricao: string;
  projetos: ProjectCard[];
}

/**
 * Dashboard de "Meus vídeos": busca + agrupamento por playlist.
 * A ordenação das playlists segue a ordem de criação; os vídeos sem playlist
 * vão para o final, num grupo próprio.
 */
export function ProjectsDashboard({
  projects,
  playlists,
}: {
  projects: ProjectCard[];
  playlists: PlaylistDto[];
}) {
  const [busca, setBusca] = useState('');

  const filtrados = useMemo(() => {
    const termo = normalizar(busca);
    if (!termo) return projects;
    return projects.filter((p) => {
      const titulo = normalizar(`${p.tituloEscolhido} ${p.ideia} ${p.tema}`);
      const playlist = normalizar(p.playlistNome);
      if (titulo.includes(termo)) return true;
      if (playlist.includes(termo)) return true;
      return casaComData(p.createdAt, termo);
    });
  }, [projects, busca]);

  const grupos = useMemo<Grupo[]>(() => {
    const porPlaylist = new Map<string, ProjectCard[]>();
    for (const p of filtrados) {
      const chave = p.playlistId ?? '';
      const lista = porPlaylist.get(chave) ?? [];
      lista.push(p);
      porPlaylist.set(chave, lista);
    }

    const resultado: Grupo[] = [];
    for (const pl of playlists) {
      const lista = porPlaylist.get(pl.id);
      if (!lista || lista.length === 0) continue;
      porPlaylist.delete(pl.id);
      resultado.push({
        id: pl.id,
        nome: pl.nome,
        descricao: pl.descricao,
        projetos: lista,
      });
    }
    // Os vídeos sem playlist ficam no fim, num grupo próprio.
    const semPlaylist = porPlaylist.get('');
    if (semPlaylist && semPlaylist.length > 0) {
      resultado.push({ id: '', nome: 'Sem playlist', descricao: '', projetos: semPlaylist });
    }
    return resultado;
  }, [filtrados, playlists]);

  const buscando = busca.trim().length > 0;

  // Sem nenhum vídeo, o grid mostra o convite para criar o primeiro.
  if (projects.length === 0) {
    return <ProjectsGrid projects={[]} />;
  }

  return (
    <div className="mt-6">
      {/* Busca: título, playlist ou data de criação */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por título, playlist ou data de criação"
          aria-label="Buscar vídeos"
          className="pl-9 pr-10"
        />
        {buscando && (
          <button
            type="button"
            onClick={() => setBusca('')}
            aria-label="Limpar busca"
            className="absolute right-2 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-card hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {buscando && (
        <p className="mt-2 text-[11px] tabular-nums text-muted-foreground" aria-live="polite">
          {filtrados.length} {filtrados.length === 1 ? 'vídeo encontrado' : 'vídeos encontrados'}
          {filtrados.length !== projects.length && ` de ${projects.length}`}
        </p>
      )}

      {filtrados.length === 0 && buscando ? (
        <div className="mt-6 rounded-xl border border-border-soft bg-card/60 px-4 py-10 text-center">
          <span className="mx-auto flex size-10 items-center justify-center rounded-xl border border-border-soft bg-panel text-muted-foreground">
            <Search className="size-5" aria-hidden />
          </span>
          <p className="mt-3 text-sm font-medium">Nada encontrado</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Tente outro título, o nome da playlist ou uma data como 04/12/2026.
          </p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => setBusca('')}>
            Limpar busca
          </Button>
        </div>
      ) : (
        grupos.map((g) => (
          <section key={g.id || 'sem-playlist'} className="mt-8 first:mt-6">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-border-soft pb-2">
              <h2 className="flex items-center gap-2 text-base font-semibold tracking-tight">
                {g.id ? (
                  <ListVideo className="size-4 text-muted-foreground" aria-hidden />
                ) : null}
                {g.nome}
              </h2>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {g.projetos.length} {g.projetos.length === 1 ? 'vídeo' : 'vídeos'}
              </span>
              {g.descricao && (
                <span className="text-[11px] text-muted-foreground">· {g.descricao}</span>
              )}
            </div>
            <ProjectsGrid projects={g.projetos} semEstadoVazio />
          </section>
        ))
      )}
    </div>
  );
}
