import { NextRequest, NextResponse } from 'next/server';
import { COOKIE_NAME, shouldUseSecureCookie } from '@/lib/auth';

export async function POST(req: NextRequest) {
  const response = NextResponse.json({ success: true, message: 'Logout realizado' });
  response.cookies.set({
    name: COOKIE_NAME,
    value: '',
    httpOnly: true,
    path: '/',
    secure: shouldUseSecureCookie(req),
    sameSite: 'lax',
    maxAge: 0,
  });
  return response;
}
