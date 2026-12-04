import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureSqlitePragmas, prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { isAdminUser } from '@/lib/permissions';
import { isValidUsername } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = new Set(['ADMIN', 'USER']);

export async function GET() {
  try {
    await ensureSqlitePragmas();
    const currentUser = await getCurrentUser();
    if (!currentUser || (!isAdminUser(currentUser) && !currentUser.permissions.canManageUsers)) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
    }

    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        active: true,
        departmentId: true,
        department: {
          select: { id: true, name: true, code: true },
        },
        canCreateOrder: true,
        viewAllStages: true,
        canEmbarcar: true,
        canSeparar: true,
        canFaturar: true,
        canEditOrder: true,
        canCancelOrder: true,
        canManageUsers: true,
        createdAt: true,
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ users });
  } catch (error) {
    console.error('Erro ao buscar usuários:', error);
    return NextResponse.json({ error: 'Erro ao listar usuários' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSqlitePragmas();
    const currentUser = await getCurrentUser();
    if (!currentUser || (!isAdminUser(currentUser) && !currentUser.permissions.canManageUsers)) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const cleanUsername =
      typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const departmentId = typeof body.departmentId === 'string' ? body.departmentId.trim() : '';
    const requestedRole = typeof body.role === 'string' ? body.role.trim().toUpperCase() : 'USER';

    if (!name || !cleanUsername || !password || !departmentId) {
      return NextResponse.json(
        { error: 'Nome, Usuário, Senha e Departamento são obrigatórios' },
        { status: 400 }
      );
    }

    if (!isValidUsername(cleanUsername)) {
      return NextResponse.json(
        {
          error:
            'Login inválido. Use de 3 a 50 caracteres (apenas letras minúsculas, números, ponto, traço ou sublinhado).',
        },
        { status: 400 }
      );
    }

    if (password.length < 6 || password.length > 128) {
      return NextResponse.json(
        { error: 'A senha deve ter entre 6 e 128 caracteres.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_ROLES.has(requestedRole)) {
      return NextResponse.json({ error: 'Perfil (role) inválido.' }, { status: 400 });
    }

    // Impede escalação de privilégio por gestores que não são ADMIN
    if (requestedRole === 'ADMIN' && !isAdminUser(currentUser)) {
      return NextResponse.json(
        { error: 'Apenas administradores podem criar outros usuários administradores.' },
        { status: 403 }
      );
    }

    const dept = await prisma.department.findUnique({ where: { id: departmentId } });
    if (!dept) {
      return NextResponse.json({ error: 'Departamento inválido.' }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({
      where: { username: cleanUsername },
    });

    if (existing) {
      return NextResponse.json(
        { error: 'Já existe um usuário cadastrado com este login' },
        { status: 409 }
      );
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = await prisma.user.create({
      data: {
        name,
        username: cleanUsername,
        password: hashedPassword,
        departmentId,
        role: requestedRole,
        active: body.active !== undefined ? Boolean(body.active) : true,
        canCreateOrder: Boolean(body.canCreateOrder),
        viewAllStages: Boolean(body.viewAllStages),
        canEmbarcar: Boolean(body.canEmbarcar),
        canSeparar: Boolean(body.canSeparar),
        canFaturar: Boolean(body.canFaturar),
        canEditOrder: Boolean(body.canEditOrder),
        canCancelOrder: Boolean(body.canCancelOrder),
        canManageUsers: Boolean(body.canManageUsers),
      },
      select: {
        id: true,
        name: true,
        username: true,
        role: true,
        active: true,
        departmentId: true,
        department: true,
        canCreateOrder: true,
        viewAllStages: true,
        canEmbarcar: true,
        canSeparar: true,
        canFaturar: true,
        canEditOrder: true,
        canCancelOrder: true,
        canManageUsers: true,
        createdAt: true,
      },
    });

    return NextResponse.json({ success: true, user: newUser }, { status: 201 });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return NextResponse.json(
        { error: 'Já existe um usuário cadastrado com este login' },
        { status: 409 }
      );
    }
    console.error('Erro ao criar usuário:', error);
    return NextResponse.json({ error: 'Erro ao criar usuário' }, { status: 500 });
  }
}
