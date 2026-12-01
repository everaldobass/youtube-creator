'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';
import { post } from '@/lib/client-api';

type Modo = 'login' | 'cadastro' | 'recuperar' | 'redefinir';

const TEXTOS: Record<Modo, { titulo: string; descricao: string; acao: string }> = {
  login: {
    titulo: 'Entrar na sua conta',
    descricao: 'Seus projetos ficam salvos na sua conta e só você vê.',
    acao: 'Entrar',
  },
  cadastro: {
    titulo: 'Criar conta',
    descricao: 'Comece a montar seus vídeos do zero. É grátis.',
    acao: 'Criar conta',
  },
  recuperar: {
    titulo: 'Recuperar senha',
    descricao: 'Informe o e-mail da conta e geraremos um link de redefinição.',
    acao: 'Enviar link',
  },
  redefinir: {
    titulo: 'Definir nova senha',
    descricao: 'Escolha uma senha com pelo menos 8 caracteres.',
    acao: 'Salvar nova senha',
  },
};

function destinoSeguro(valor: string | null): string {
  if (!valor || !valor.startsWith('/') || valor.startsWith('//')) return '/';
  return valor;
}

export function AuthForm({ modo }: { modo: Modo }) {
  const router = useRouter();
  const params = useSearchParams();
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [token, setToken] = useState(params.get('token') ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const texto = TEXTOS[modo];
  const destino = destinoSeguro(params.get('destino'));

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setAviso(null);
    setEnviando(true);
    try {
      if (modo === 'login') {
        await post('/auth/login', { email, senha });
        router.replace(destino);
        router.refresh();
      } else if (modo === 'cadastro') {
        await post('/auth/register', { nome, email, senha });
        router.replace(destino);
        router.refresh();
      } else if (modo === 'recuperar') {
        const resposta = await post<{ enviado: boolean; token?: string }>('/auth/forgot-password', {
          email,
        });
        if (resposta.token) {
          setToken(resposta.token);
          setAviso(
            'Ambiente de desenvolvimento: use o link abaixo para definir a nova senha.',
          );
        } else {
          setAviso('Se este e-mail tiver conta, o link de redefinição foi enviado.');
        }
      } else {
        await post('/auth/reset-password', { token, senha });
        setAviso('Senha alterada. Você já pode entrar com a nova senha.');
      }
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível concluir.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-md flex-col justify-center px-4 py-10">
      <div className="rounded-xl border border-border-soft bg-card p-6 shadow-sm sm:p-8">
        <h1 className="text-xl font-semibold tracking-tight">{texto.titulo}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{texto.descricao}</p>

        <form onSubmit={enviar} className="mt-6 space-y-4" noValidate>
          {modo === 'cadastro' && (
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome</Label>
              <Input
                id="nome"
                name="nome"
                autoComplete="name"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                required
                minLength={2}
                maxLength={80}
              />
            </div>
          )}

          {modo !== 'redefinir' && (
            <div className="space-y-1.5">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          )}

          {modo === 'redefinir' && (
            <div className="space-y-1.5">
              <Label htmlFor="token">Código do link</Label>
              <Input
                id="token"
                name="token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
                autoComplete="one-time-code"
              />
            </div>
          )}

          {modo !== 'recuperar' && (
            <div className="space-y-1.5">
              <Label htmlFor="senha">{modo === 'redefinir' ? 'Nova senha' : 'Senha'}</Label>
              <Input
                id="senha"
                name="senha"
                type="password"
                autoComplete={modo === 'login' ? 'current-password' : 'new-password'}
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                required
                minLength={modo === 'login' ? 1 : 8}
              />
            </div>
          )}

          {erro && <Alert variant="error" title="Não foi possível concluir" description={erro} />}
          {aviso && (
            <Alert variant="info" title="Tudo certo" description={aviso} />
          )}
          {aviso && token && modo === 'recuperar' && (
            <Link
              href={`/redefinir-senha?token=${encodeURIComponent(token)}`}
              className="block text-sm font-medium text-brand underline-offset-4 hover:underline"
            >
              Abrir formulário de nova senha
            </Link>
          )}

          <Button type="submit" className="w-full" disabled={enviando}>
            {enviando && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {texto.acao}
          </Button>
        </form>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
          {modo === 'login' && (
            <>
              <Link href="/cadastro" className="hover:text-foreground">
                Criar conta
              </Link>
              <Link href="/recuperar-senha" className="hover:text-foreground">
                Esqueci a senha
              </Link>
            </>
          )}
          {modo === 'cadastro' && (
            <Link href="/login" className="hover:text-foreground">
              Já tenho conta
            </Link>
          )}
          {(modo === 'recuperar' || modo === 'redefinir') && (
            <Link href="/login" className="hover:text-foreground">
              Voltar para o login
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
