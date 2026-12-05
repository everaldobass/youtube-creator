import { NextResponse, type NextRequest } from 'next/server';
import { NOME_COOKIE_SESSAO } from '@yt/shared';

const PUBLICAS = ['/login', '/cadastro', '/recuperar-senha', '/redefinir-senha'];

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const temSessao = Boolean(req.cookies.get(NOME_COOKIE_SESSAO)?.value);
  const publica = PUBLICAS.some((p) => pathname === p);

  if (!temSessao && !publica) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?destino=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  if (temSessao && publica) {
    const url = req.nextUrl.clone();
    url.pathname = '/';
    url.search = '';
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)',
  ],
};
