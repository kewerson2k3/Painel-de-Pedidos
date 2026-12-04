import { NextRequest, NextResponse } from 'next/server';
import { verifyJwtEdge } from '@/lib/jwt-edge';

const COOKIE_NAME = 'painel_session';

const PUBLIC_EXACT_PATHS = new Set(['/favicon.ico', '/favicon.png', '/logo.png']);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (
    pathname.startsWith('/api/auth/login') ||
    pathname.startsWith('/api/health') ||
    pathname.startsWith('/_next/') ||
    PUBLIC_EXACT_PATHS.has(pathname)
  ) {
    return NextResponse.next();
  }

  const token = req.cookies.get(COOKIE_NAME)?.value;
  const verifiedPayload = token ? await verifyJwtEdge(token) : null;

  if (pathname === '/login') {
    if (verifiedPayload) {
      return NextResponse.redirect(new URL('/', req.url));
    }

    const res = NextResponse.next();
    if (token && !verifiedPayload) {
      res.cookies.delete(COOKIE_NAME);
    }
    return res;
  }

  if (!verifiedPayload) {
    if (pathname.startsWith('/api/')) {
      const res = NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
      if (token) res.cookies.delete(COOKIE_NAME);
      return res;
    }

    const loginUrl = new URL('/login', req.url);
    loginUrl.searchParams.set('redirect', pathname);
    const res = NextResponse.redirect(loginUrl);
    if (token) res.cookies.delete(COOKIE_NAME);
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
