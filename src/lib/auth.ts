import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getJwtSecret } from '@/lib/jwt-edge';

const COOKIE_NAME = 'painel_session';

export interface UserPermissions {
  canCreateOrder: boolean;
  viewAllStages: boolean;
  canEmbarcar: boolean;
  canSeparar: boolean;
  canFaturar: boolean;
  canEditOrder: boolean;
  canCancelOrder: boolean;
  canManageUsers: boolean;
}

export interface AuthUserPayload {
  id: string;
  name: string;
  username: string;
  role: string;
  departmentId: string;
  departmentName: string;
  departmentCode: string;
  permissions: UserPermissions;
}

export function buildUserPayload(user: {
  id: string;
  name: string;
  username: string;
  role: string;
  departmentId: string;
  department?: { id: string; name: string; code: string } | null;
  canCreateOrder: boolean;
  viewAllStages: boolean;
  canEmbarcar: boolean;
  canSeparar: boolean;
  canFaturar: boolean;
  canEditOrder: boolean;
  canCancelOrder: boolean;
  canManageUsers: boolean;
}): AuthUserPayload {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    departmentId: user.department?.id || user.departmentId || '',
    departmentName: user.department?.name || 'Geral',
    departmentCode: user.department?.code || 'GERAL',
    permissions: {
      canCreateOrder: user.canCreateOrder,
      viewAllStages: user.viewAllStages,
      canEmbarcar: user.canEmbarcar,
      canSeparar: user.canSeparar,
      canFaturar: user.canFaturar,
      canEditOrder: user.canEditOrder,
      canCancelOrder: user.canCancelOrder,
      canManageUsers: user.canManageUsers,
    },
  };
}

export function signToken(payload: AuthUserPayload): string {
  return jwt.sign(payload, getJwtSecret(), { algorithm: 'HS256', expiresIn: '7d' });
}

export function verifyToken(token: string): AuthUserPayload | null {
  try {
    return jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as AuthUserPayload;
  } catch {
    return null;
  }
}

/**
 * Determina se o cookie de sessão deve usar a flag Secure.
 * Respeita COOKIE_SECURE ('true' | 'false') ou detecta automaticamente HTTPS,
 * evitando falhas de login em acesso local HTTP via IP da rede interna.
 */
export function shouldUseSecureCookie(req: NextRequest): boolean {
  const envCookieSecure = process.env.COOKIE_SECURE?.trim().toLowerCase();
  if (envCookieSecure === 'true') return true;
  if (envCookieSecure === 'false') return false;

  const forwardedProto = req.headers.get('x-forwarded-proto')?.split(',')[0].trim().toLowerCase();
  return req.nextUrl.protocol === 'https:' || forwardedProto === 'https';
}

async function resolveActiveUser(token: string): Promise<AuthUserPayload | null> {
  const decoded = verifyToken(token);
  if (!decoded?.id) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: decoded.id },
    include: { department: true },
  });

  if (!dbUser || !dbUser.active) {
    return null;
  }

  return buildUserPayload(dbUser);
}

/**
 * Obtém o usuário autenticado validando assinatura JWT e status ativo/permissões em tempo real no banco.
 */
export async function getCurrentUser(): Promise<AuthUserPayload | null> {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return resolveActiveUser(token);
}

export async function getCurrentUserFromReq(req: NextRequest): Promise<AuthUserPayload | null> {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return resolveActiveUser(token);
}

export { COOKIE_NAME };
