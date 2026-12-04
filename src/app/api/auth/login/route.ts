import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import {
  buildUserPayload,
  signToken,
  COOKIE_NAME,
  shouldUseSecureCookie,
} from '@/lib/auth';
import {
  checkLoginRateLimit,
  recordFailedLoginAttempt,
  clearLoginAttempts,
} from '@/lib/rate-limit';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip')?.trim() || 'local';
}

export async function POST(req: NextRequest) {
  try {
    let body: { username?: unknown; password?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 });
    }

    const usernameRaw = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const passwordRaw = typeof body.password === 'string' ? body.password : '';

    if (!usernameRaw || !passwordRaw) {
      return NextResponse.json(
        { error: 'Usuário e senha são obrigatórios' },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(req);
    const rateKey = `${clientIp}:${usernameRaw}`;
    const ipRateKey = `ip:${clientIp}`;

    const userLimit = checkLoginRateLimit(rateKey);
    const ipLimit = checkLoginRateLimit(ipRateKey);

    if (!userLimit.allowed || !ipLimit.allowed) {
      const retryAfter = Math.max(userLimit.retryAfterSeconds, ipLimit.retryAfterSeconds);
      return NextResponse.json(
        {
          error: `Muitas tentativas de login. Aguarde ${Math.ceil(retryAfter / 60)} minuto(s) e tente novamente.`,
        },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfter) },
        }
      );
    }

    const user = await prisma.user.findUnique({
      where: { username: usernameRaw },
      include: { department: true },
    });

    if (!user) {
      recordFailedLoginAttempt(rateKey);
      recordFailedLoginAttempt(ipRateKey);
      return NextResponse.json(
        { error: 'Credenciais inválidas' },
        { status: 401 }
      );
    }

    if (!user.active) {
      return NextResponse.json(
        { error: 'Usuário desativado pelo administrador' },
        { status: 403 }
      );
    }

    const passwordMatch = await bcrypt.compare(passwordRaw, user.password);
    if (!passwordMatch) {
      recordFailedLoginAttempt(rateKey);
      recordFailedLoginAttempt(ipRateKey);
      return NextResponse.json(
        { error: 'Credenciais inválidas' },
        { status: 401 }
      );
    }

    clearLoginAttempts(rateKey);
    clearLoginAttempts(ipRateKey);

    const payload = buildUserPayload(user);
    const token = signToken(payload);

    const response = NextResponse.json({
      success: true,
      user: payload,
    });

    response.cookies.set({
      name: COOKIE_NAME,
      value: token,
      httpOnly: true,
      path: '/',
      secure: shouldUseSecureCookie(req),
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7, // 7 dias
    });

    return response;
  } catch (error) {
    console.error('Erro no login:', error);
    return NextResponse.json(
      { error: 'Erro interno ao realizar autenticação' },
      { status: 500 }
    );
  }
}
