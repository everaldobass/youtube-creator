'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ListVideo, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import type { PlaylistDto } from '@yt/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toaster';
import { apiFetch, del, patch, post } from '@/lib/client-api';

interface Formulario {
  nome: string;
  descricao: string;
}

const FORM_VAZIO: Formulario = { nome: '', descricao: '' };

/**
 * Cadastro de playlists: agrupam os vídeos do usuário ("Cultura Popular",
 * "O Protagonista", "Fortnua"…). Apagar a playlist não apaga os vídeos.
 */
export function Playlists({
  inicial,
  erroInicial = '',
}: {
  inicial?: PlaylistDto[] | null;
  erroInicial?: string;
}) {
  const router = useRouter();
  const [lista, setLista] = useState<PlaylistDto[]>(inicial ?? []);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(erroInicial);
  const [dialogo, setDialogo] = useState<
    { tipo: 'novo' } | { tipo: 'editar'; playlist: PlaylistDto } | { tipo: 'excluir'; playlist: PlaylistDto } | null
  >(null);
  const [form, setForm] = useState<Formulario>(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      setLista(await apiFetch<PlaylistDto[]>('/playlists'));
      setErro('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar as playlists.');
    } finally {
      setCarregando(false);
    }
  }, []);

  // A página já traz os dados; recarrega ao voltar de outra tela.
  useEffect(() => {
    if (!inicial) void carregar();
  }, [inicial, carregar]);

  const abrirNovo = () => {
    setForm(FORM_VAZIO);
    setErroForm('');
    setDialogo({ tipo: 'novo' });
  };

  const abrirEdicao = (p: PlaylistDto) => {
    setForm({ nome: p.nome, descricao: p.descricao });
    setErroForm('');
    setDialogo({ tipo: 'editar', playlist: p });
  };

  async function salvar() {
    if (!dialogo) return;
    setSalvando(true);
    setErroForm('');
    try {
      if (dialogo.tipo === 'novo') {
        await post<PlaylistDto>('/playlists', {
          nome: form.nome.trim(),
          descricao: form.descricao.trim(),
        });
        toast({ titulo: 'Playlist criada', descricao: form.nome });
      } else {
        await patch<PlaylistDto>(`/playlists/${dialogo.playlist.id}`, {
          nome: form.nome.trim(),
          descricao: form.descricao.trim(),
        });
        toast({ titulo: 'Playlist atualizada', descricao: form.nome });
      }
      setDialogo(null);
      await carregar();
      router.refresh();
    } catch (e) {
      setErroForm(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  async function excluir() {
    if (dialogo?.tipo !== 'excluir') return;
    setSalvando(true);
    setErroForm('');
    try {
      await del<void>(`/playlists/${dialogo.playlist.id}`);
      toast({
        titulo: 'Playlist excluída',
        descricao: 'Os vídeos continuam existindo, agora sem playlist.',
      });
      setDialogo(null);
      await carregar();
      router.refresh();
    } catch (e) {
      setErroForm(e instanceof Error ? e.message : 'Não foi possível excluir.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] tabular-nums text-muted-foreground">
          {lista.length} {lista.length === 1 ? 'playlist' : 'playlists'}
        </p>
        <Button type="button" size="sm" onClick={abrirNovo}>
          <Plus className="size-4" /> Nova playlist
        </Button>
      </div>

      {erro && (
        <Alert
          variant="error"
          className="mt-4"
          title="Não foi possível carregar as playlists"
          description={erro}
          action={
            <Button variant="outline" size="sm" onClick={() => void carregar()}>
              Tentar de novo
            </Button>
          }
        />
      )}

      {!erro && lista.length === 0 && (
        <Card className="mt-4">
          <CardContent className="p-8 text-center">
            <span className="mx-auto flex size-12 items-center justify-center rounded-xl border border-border-soft bg-panel text-muted-foreground">
              <ListVideo className="size-6" aria-hidden />
            </span>
            <p className="mt-3 text-sm font-medium">Nenhuma playlist cadastrada</p>
            <p className="mx-auto mt-1 max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Use playlists para separar os vídeos por tema ou série — por exemplo, “Cultura
              Popular” ou “O Protagonista”. Depois, escolha a playlist na etapa 1 do vídeo.
            </p>
            <Button type="button" className="mt-4" onClick={abrirNovo}>
              <Plus className="size-4" /> Criar a primeira playlist
            </Button>
          </CardContent>
        </Card>
      )}

      {!erro && lista.length > 0 && (
        <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lista.map((p) => (
            <li key={p.id}>
              <Card className="flex h-full flex-col transition-colors hover:border-border">
                <CardContent className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.01em]">
                      {p.nome}
                    </h2>
                    <Badge variant="outline">
                      {p.videos} {p.videos === 1 ? 'vídeo' : 'vídeos'}
                    </Badge>
                  </div>
                  {p.descricao && (
                    <p className="line-clamp-2 text-[13px] leading-relaxed text-muted-foreground">
                      {p.descricao}
                    </p>
                  )}
                  <div className="mt-auto flex items-center gap-1 border-t border-border-soft pt-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="px-2 text-muted-foreground hover:text-foreground"
                      onClick={() => abrirEdicao(p)}
                    >
                      <Pencil className="size-4" /> Editar
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="px-2 text-muted-foreground hover:bg-danger/10 hover:text-danger"
                      onClick={() => {
                        setErroForm('');
                        setDialogo({ tipo: 'excluir', playlist: p });
                      }}
                    >
                      <Trash2 className="size-4" /> Excluir
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {carregando && lista.length > 0 && (
        <p className="mt-3 text-[11px] text-muted-foreground" aria-live="polite">
          Atualizando…
        </p>
      )}

      {/* Diálogo de criação/edição */}
      <Dialog
        open={dialogo?.tipo === 'novo' || dialogo?.tipo === 'editar'}
        onClose={() => setDialogo(null)}
        title={dialogo?.tipo === 'editar' ? 'Editar playlist' : 'Nova playlist'}
        description={
          dialogo?.tipo === 'editar'
            ? 'Mude o nome ou a descrição da playlist.'
            : 'Dê um nome ao agrupamento de vídeos. Ex.: “Cultura Popular”, “O Protagonista”.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogo(null)}>
              Cancelar
            </Button>
            <Button type="button" onClick={salvar} disabled={salvando}>
              {salvando ? <Loader2 className="size-4 animate-spin" /> : null}
              {salvando ? 'Salvando…' : 'Salvar'}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <div>
            <Label htmlFor="p-nome">Nome</Label>
            <Input
              id="p-nome"
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              placeholder="Ex.: Cultura Popular"
              maxLength={80}
            />
          </div>
          <div>
            <Label htmlFor="p-descricao">Descrição (opcional)</Label>
            <Textarea
              id="p-descricao"
              value={form.descricao}
              onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
              placeholder="Do que trata essa playlist?"
              rows={3}
              maxLength={300}
            />
          </div>
          {erroForm && (
            <Alert variant="error" title="Não foi possível salvar" description={erroForm} />
          )}
        </div>
      </Dialog>

      {/* Diálogo de exclusão */}
      <Dialog
        open={dialogo?.tipo === 'excluir'}
        onClose={() => setDialogo(null)}
        tone="danger"
        title="Excluir playlist?"
        description={
          dialogo?.tipo === 'excluir'
            ? `A playlist “${dialogo.playlist.nome}” será apagada. Os ${dialogo.playlist.videos} ${
                dialogo.playlist.videos === 1 ? 'vídeo' : 'vídeos'
              } dela continuam existindo, mas ficam sem playlist.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogo(null)}>
              Cancelar
            </Button>
            <Button variant="destructive-solid" onClick={excluir} disabled={salvando}>
              {salvando ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              {salvando ? 'Excluindo…' : 'Excluir playlist'}
            </Button>
          </>
        }
      >
        {erroForm && (
          <Alert variant="error" title="Não foi possível excluir" description={erroForm} />
        )}
      </Dialog>
    </div>
  );
}
