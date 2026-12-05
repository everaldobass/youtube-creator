'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserRoundX,
} from 'lucide-react';
import type { Papel, UsuarioAdminDto, UsuariosListaDto } from '@yt/shared';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { toast } from '@/components/ui/toaster';
import { apiFetch, del, patch, post } from '@/lib/client-api';

interface Formulario {
  nome: string;
  email: string;
  senha: string;
  papel: Papel;
  ativo: boolean;
}

const FORM_VAZIO: Formulario = {
  nome: '',
  email: '',
  senha: '',
  papel: 'usuario',
  ativo: true,
};

type Dialogo =
  | { tipo: 'novo' }
  | { tipo: 'editar'; usuario: UsuarioAdminDto }
  | { tipo: 'excluir'; usuario: UsuarioAdminDto }
  | { tipo: 'sessoes'; usuario: UsuarioAdminDto }
  | null;

/**
 * CRUD de usuários (área do administrador).
 * A API exige papel de admin; a tela só aparece para administradores.
 */
export function Usuarios({
  inicial,
  erroInicial = '',
  usuarioAtualId,
}: {
  inicial?: UsuariosListaDto | null;
  erroInicial?: string;
  /** Id do administrador logado: protege a própria conta na interface. */
  usuarioAtualId?: string;
}) {
  const [dados, setDados] = useState<UsuariosListaDto | null>(inicial ?? null);
  const [busca, setBusca] = useState('');
  const [filtroPapel, setFiltroPapel] = useState<'' | Papel>('');
  const [filtroAtivo, setFiltroAtivo] = useState<'' | 'true' | 'false'>('');
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState(erroInicial);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [form, setForm] = useState<Formulario>(FORM_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const params = new URLSearchParams();
      if (busca.trim()) params.set('busca', busca.trim());
      if (filtroPapel) params.set('papel', filtroPapel);
      if (filtroAtivo) params.set('ativo', filtroAtivo);
      const query = params.toString();
      const d = await apiFetch<UsuariosListaDto>(`/usuarios${query ? `?${query}` : ''}`);
      setDados(d);
      setErro('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível carregar os usuários.');
    } finally {
      setCarregando(false);
    }
  }, [busca, filtroPapel, filtroAtivo]);

  // A página já traz os dados; recarrega quando há filtro/search ativo.
  useEffect(() => {
    if (!busca && !filtroPapel && !filtroAtivo) return;
    const t = window.setTimeout(() => void carregar(), 250);
    return () => window.clearTimeout(t);
  }, [busca, filtroPapel, filtroAtivo, carregar]);

  const abrirNovo = () => {
    setForm(FORM_VAZIO);
    setErroForm('');
    setDialogo({ tipo: 'novo' });
  };

  const abrirEdicao = (u: UsuarioAdminDto) => {
    setForm({ nome: u.nome, email: u.email, senha: '', papel: u.papel, ativo: u.ativo });
    setErroForm('');
    setDialogo({ tipo: 'editar', usuario: u });
  };

  async function salvar() {
    if (!dialogo) return;
    setSalvando(true);
    setErroForm('');
    try {
      if (dialogo.tipo === 'novo') {
        await post<UsuarioAdminDto>('/usuarios', {
          nome: form.nome.trim(),
          email: form.email.trim(),
          senha: form.senha,
          papel: form.papel,
          ativo: form.ativo,
        });
        toast({ titulo: 'Usuário criado', descricao: `${form.nome} já pode entrar.` });
      } else {
        const corpo: Record<string, unknown> = {
          nome: form.nome.trim(),
          email: form.email.trim(),
          papel: form.papel,
          ativo: form.ativo,
        };
        // Senha em branco = manter a senha atual.
        if (form.senha) corpo.senha = form.senha;
        await patch<UsuarioAdminDto>(`/usuarios/${dialogo.usuario.id}`, corpo);
        toast({
          titulo: 'Usuário atualizado',
          descricao: form.senha
            ? 'A senha foi trocada e as sessões dele foram encerradas.'
            : 'As alterações foram salvas.',
        });
      }
      setDialogo(null);
      await carregar();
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
      await del<void>(`/usuarios/${dialogo.usuario.id}`);
      toast({ titulo: 'Usuário excluído', descricao: 'A conta e os projetos dele foram removidos.' });
      setDialogo(null);
      await carregar();
    } catch (e) {
      setErroForm(e instanceof Error ? e.message : 'Não foi possível excluir.');
    } finally {
      setSalvando(false);
    }
  }

  async function revogarSessoes() {
    if (dialogo?.tipo !== 'sessoes') return;
    setSalvando(true);
    setErroForm('');
    try {
      await post<void>(`/usuarios/${dialogo.usuario.id}/sessoes/revogar`);
      toast({
        titulo: 'Sessões encerradas',
        descricao: `${dialogo.usuario.nome || dialogo.usuario.email} precisa entrar de novo.`,
      });
      setDialogo(null);
      await carregar();
    } catch (e) {
      setErroForm(e instanceof Error ? e.message : 'Não foi possível encerrar as sessões.');
    } finally {
      setSalvando(false);
    }
  }

  const usuarios = dados?.usuarios ?? [];
  const ehVoce = (u: UsuarioAdminDto) => u.id === usuarioAtualId;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] tabular-nums text-muted-foreground">
          {dados ? `${dados.total} ${dados.total === 1 ? 'usuário' : 'usuários'}` : '—'}
        </p>
        <Button type="button" size="sm" onClick={abrirNovo}>
          <Plus className="size-4" /> Novo usuário
        </Button>
      </div>

      {/* Filtros */}
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou e-mail"
            aria-label="Buscar usuários"
            className="pl-9"
          />
        </div>
        <select
          value={filtroPapel}
          onChange={(e) => setFiltroPapel(e.target.value as '' | Papel)}
          aria-label="Filtrar por papel"
          className="h-10 w-full rounded-md border border-border bg-panel px-3 text-sm sm:w-auto"
        >
          <option value="">Todos os papéis</option>
          <option value="admin">Administradores</option>
          <option value="usuario">Usuários</option>
        </select>
        <select
          value={filtroAtivo}
          onChange={(e) => setFiltroAtivo(e.target.value as '' | 'true' | 'false')}
          aria-label="Filtrar por situação"
          className="h-10 w-full rounded-md border border-border bg-panel px-3 text-sm sm:w-auto"
        >
          <option value="">Todas as situações</option>
          <option value="true">Ativos</option>
          <option value="false">Desativados</option>
        </select>
      </div>

      {erro && (
        <Alert
          variant="error"
          className="mt-4"
          title="Não foi possível carregar os usuários"
          description={erro}
          action={
            <Button variant="outline" size="sm" onClick={() => void carregar()}>
              Tentar de novo
            </Button>
          }
        />
      )}

      {!erro && !dados && (
        <div className="mt-4 h-64 animate-pulse rounded-xl border border-border-soft bg-card/60" />
      )}

      {!erro && dados && usuarios.length === 0 && (
        <Card className="mt-4">
          <CardContent className="p-8 text-center">
            <UserRoundX className="mx-auto size-8 text-muted-foreground" aria-hidden />
            <p className="mt-3 text-sm font-medium">Nenhum usuário encontrado</p>
            <p className="mt-1 text-[13px] text-muted-foreground">
              Ajuste a busca ou os filtros para ver outras contas.
            </p>
          </CardContent>
        </Card>
      )}

      {!erro && usuarios.length > 0 && (
        <div className="mt-4 overflow-hidden rounded-xl border border-border-soft">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border-soft bg-panel/60 text-left">
                <th className="px-4 py-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Usuário
                </th>
                <th className="hidden px-4 py-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:table-cell">
                  Papel
                </th>
                <th className="hidden px-4 py-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground md:table-cell">
                  Projetos
                </th>
                <th className="px-4 py-3 text-right text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                  Ações
                </th>
              </tr>
            </thead>
            <tbody>
              {usuarios.map((u) => (
                <tr key={u.id} className="border-b border-border-soft last:border-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">{u.nome || '(sem nome)'}</span>
                      {!u.ativo && <Badge variant="danger">desativado</Badge>}
                      {ehVoce(u) && <Badge variant="brand">você</Badge>}
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">{u.email}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 sm:hidden">
                      <Badge variant={u.papel === 'admin' ? 'brand' : 'default'}>
                        {u.papel === 'admin' ? 'admin' : 'usuário'}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground">
                        {u.projetos} {u.projetos === 1 ? 'projeto' : 'projetos'}
                      </span>
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <Badge variant={u.papel === 'admin' ? 'brand' : 'default'}>
                      {u.papel === 'admin' ? 'admin' : 'usuário'}
                    </Badge>
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      {u.sessoesAtivas > 0
                        ? `${u.sessoesAtivas} ${u.sessoesAtivas === 1 ? 'sessão ativa' : 'sessões ativas'}`
                        : 'sem sessão ativa'}
                    </div>
                  </td>
                  <td className="hidden px-4 py-3 tabular-nums text-muted-foreground md:table-cell">
                    {u.projetos}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Editar ${u.email}`}
                        title="Editar"
                        onClick={() => abrirEdicao(u)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Encerrar as sessões de ${u.email}`}
                        title="Encerrar as sessões"
                        onClick={() => {
                          setErroForm('');
                          setDialogo({ tipo: 'sessoes', usuario: u });
                        }}
                        disabled={u.sessoesAtivas === 0}
                      >
                        <KeyRound className="size-4" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Excluir ${u.email}`}
                        title="Excluir"
                        className="text-danger hover:bg-danger/10 hover:text-danger"
                        onClick={() => {
                          setErroForm('');
                          setDialogo({ tipo: 'excluir', usuario: u });
                        }}
                        disabled={ehVoce(u)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {carregando && !dados && (
        <p className="mt-3 text-[11px] text-muted-foreground" aria-live="polite">
          Carregando…
        </p>
      )}

      {/* Diálogo de criação/edição */}
      <Dialog
        open={dialogo?.tipo === 'novo' || dialogo?.tipo === 'editar'}
        onClose={() => setDialogo(null)}
        title={dialogo?.tipo === 'editar' ? 'Editar usuário' : 'Novo usuário'}
        description={
          dialogo?.tipo === 'editar'
            ? 'Trocar a senha ou mudar o papel encerra as sessões abertas do usuário.'
            : 'A conta pode entrar imediatamente com a senha definida aqui.'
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
            <Label htmlFor="u-nome">Nome</Label>
            <Input
              id="u-nome"
              value={form.nome}
              onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
              placeholder="Nome da pessoa"
            />
          </div>
          <div>
            <Label htmlFor="u-email">E-mail</Label>
            <Input
              id="u-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="pessoa@exemplo.com"
            />
          </div>
          <div>
            <Label htmlFor="u-senha">
              {dialogo?.tipo === 'editar' ? 'Nova senha (opcional)' : 'Senha'}
            </Label>
            <PasswordInput
              id="u-senha"
              value={form.senha}
              onChange={(e) => setForm((f) => ({ ...f, senha: e.target.value }))}
              placeholder={
                dialogo?.tipo === 'editar'
                  ? 'Deixe em branco para manter a senha atual'
                  : 'Mínimo de 8 caracteres'
              }
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="u-papel">Papel</Label>
              <select
                id="u-papel"
                value={form.papel}
                onChange={(e) => setForm((f) => ({ ...f, papel: e.target.value as Papel }))}
                className="h-10 w-full rounded-md border border-border bg-panel px-3 text-sm"
              >
                <option value="usuario">Usuário</option>
                <option value="admin">Administrador</option>
              </select>
            </div>
            <div>
              <Label htmlFor="u-ativo">Situação</Label>
              <select
                id="u-ativo"
                value={form.ativo ? 'true' : 'false'}
                onChange={(e) =>
                  setForm((f) => ({ ...f, ativo: e.target.value === 'true' }))
                }
                className="h-10 w-full rounded-md border border-border bg-panel px-3 text-sm"
              >
                <option value="true">Ativo</option>
                <option value="false">Desativado</option>
              </select>
            </div>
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
        title="Excluir usuário?"
        description={
          dialogo?.tipo === 'excluir'
            ? `A conta de ${dialogo.usuario.email} e todos os projetos dela (${dialogo.usuario.projetos}) serão apagados. Não dá para desfazer.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogo(null)}>
              Cancelar
            </Button>
            <Button variant="destructive-solid" onClick={excluir} disabled={salvando}>
              {salvando ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              {salvando ? 'Excluindo…' : 'Excluir definitivamente'}
            </Button>
          </>
        }
      >
        {erroForm && (
          <Alert variant="error" title="Não foi possível excluir" description={erroForm} />
        )}
      </Dialog>

      {/* Diálogo de revogação de sessões */}
      <Dialog
        open={dialogo?.tipo === 'sessoes'}
        onClose={() => setDialogo(null)}
        title="Encerrar as sessões?"
        description={
          dialogo?.tipo === 'sessoes'
            ? `Todas as sessões abertas de ${dialogo.usuario.email} serão encerradas. A conta continua existindo, mas ele precisa entrar de novo.`
            : undefined
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialogo(null)}>
              Cancelar
            </Button>
            <Button variant="destructive-solid" onClick={revogarSessoes} disabled={salvando}>
              {salvando ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              {salvando ? 'Encerrando…' : 'Encerrar sessões'}
            </Button>
          </>
        }
      >
        {erroForm && (
          <Alert variant="error" title="Não foi possível encerrar" description={erroForm} />
        )}
      </Dialog>
    </div>
  );
}
