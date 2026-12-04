import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureSqlitePragmas, prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { isAdminUser } from '@/lib/permissions';
import { isValidUsername } from '@/lib/validation';

interface RouteContext {
  params: { id: string };
}

const ALLOWED_ROLES = new Set(['ADMIN', 'USER']);

export async function PUT(req: NextRequest, { params }: RouteContext) {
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

    const existingUser = await prisma.user.findUnique({
      where: { id: params.id },
    });

    if (!existingUser) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });
    }

    if (existingUser.role === 'ADMIN' && !isAdminUser(currentUser)) {
      return NextResponse.json(
        { error: 'Apenas administradores podem editar outro administrador.' },
        { status: 403 }
      );
    }

    const updateData: any = {};

    if (body.name !== undefined) {
      const cleanName = typeof body.name === 'string' ? body.name.trim() : '';
      if (!cleanName) {
        return NextResponse.json({ error: 'Nome é obrigatório.' }, { status: 400 });
      }
      updateData.name = cleanName;
    }

    if (body.username !== undefined) {
      const cleanUsername =
        typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      if (!isValidUsername(cleanUsername)) {
        return NextResponse.json(
          { error: 'Login inválido. Use de 3 a 50 caracteres alfanuméricos, ponto, traço ou sublinhado.' },
          { status: 400 }
        );
      }
      if (cleanUsername !== existingUser.username) {
        const usernameInUse = await prisma.user.findUnique({
          where: { username: cleanUsername },
        });
        if (usernameInUse) {
          return NextResponse.json(
            { error: 'Este nome de usuário já está em uso' },
            { status: 409 }
          );
        }
        updateData.username = cleanUsername;
      }
    }

    if (typeof body.password === 'string' && body.password.trim().length > 0) {
      const cleanPass = body.password.trim();
      if (cleanPass.length < 6 || cleanPass.length > 128) {
        return NextResponse.json(
          { error: 'A senha deve ter entre 6 e 128 caracteres.' },
          { status: 400 }
        );
      }
      updateData.password = await bcrypt.hash(cleanPass, 10);
    }

    if (body.departmentId !== undefined) {
      const cleanDeptId = typeof body.departmentId === 'string' ? body.departmentId.trim() : '';
      const dept = await prisma.department.findUnique({ where: { id: cleanDeptId } });
      if (!dept) {
        return NextResponse.json({ error: 'Departamento inválido.' }, { status: 400 });
      }
      updateData.departmentId = cleanDeptId;
    }

    if (body.role !== undefined) {
      const requestedRole = String(body.role).trim().toUpperCase();
      if (!ALLOWED_ROLES.has(requestedRole)) {
        return NextResponse.json({ error: 'Perfil (role) inválido.' }, { status: 400 });
      }
      if (requestedRole === 'ADMIN' && !isAdminUser(currentUser)) {
        return NextResponse.json(
          { error: 'Apenas administradores podem conceder perfil de administrador.' },
          { status: 403 }
        );
      }
      updateData.role = requestedRole;
    }

    if (body.active !== undefined) updateData.active = Boolean(body.active);
    if (body.canCreateOrder !== undefined) updateData.canCreateOrder = Boolean(body.canCreateOrder);
    if (body.viewAllStages !== undefined) updateData.viewAllStages = Boolean(body.viewAllStages);
    if (body.canEmbarcar !== undefined) updateData.canEmbarcar = Boolean(body.canEmbarcar);
    if (body.canSeparar !== undefined) updateData.canSeparar = Boolean(body.canSeparar);
    if (body.canFaturar !== undefined) updateData.canFaturar = Boolean(body.canFaturar);
    if (body.canEditOrder !== undefined) updateData.canEditOrder = Boolean(body.canEditOrder);
    if (body.canCancelOrder !== undefined) updateData.canCancelOrder = Boolean(body.canCancelOrder);
    if (body.canManageUsers !== undefined) updateData.canManageUsers = Boolean(body.canManageUsers);

    // Impede remover ou desativar o último administrador ativo do sistema
    const nextRole = updateData.role ?? existingUser.role;
    const nextActive = updateData.active ?? existingUser.active;
    if (existingUser.role === 'ADMIN' && existingUser.active && (nextRole !== 'ADMIN' || !nextActive)) {
      const activeAdminsCount = await prisma.user.count({
        where: { role: 'ADMIN', active: true },
      });
      if (activeAdminsCount <= 1) {
        return NextResponse.json(
          { error: 'Não é possível desativar ou rebaixar o único administrador ativo do sistema.' },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: params.id },
      data: updateData,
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

    return NextResponse.json({ success: true, user: updated });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return NextResponse.json({ error: 'Este nome de usuário já está em uso' }, { status: 409 });
    }
    console.error('Erro ao atualizar usuário:', error);
    return NextResponse.json({ error: 'Erro ao atualizar dados do usuário' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  try {
    await ensureSqlitePragmas();
    const currentUser = await getCurrentUser();
    if (!currentUser || (!isAdminUser(currentUser) && !currentUser.permissions.canManageUsers)) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 });
    }

    if (currentUser.id === params.id) {
      return NextResponse.json(
        { error: 'Você não pode desativar seu próprio usuário atual' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { id: params.id } });
    if (!user) {
      return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 });
    }

    if (user.role === 'ADMIN' && !isAdminUser(currentUser)) {
      return NextResponse.json(
        { error: 'Apenas administradores podem desativar outro administrador.' },
        { status: 403 }
      );
    }

    if (user.role === 'ADMIN' && user.active) {
      const activeAdminsCount = await prisma.user.count({
        where: { role: 'ADMIN', active: true },
      });
      if (activeAdminsCount <= 1) {
        return NextResponse.json(
          { error: 'Não é possível desativar o único administrador ativo do sistema.' },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: params.id },
      data: { active: !user.active },
    });

    return NextResponse.json({
      success: true,
      message: updated.active ? 'Usuário ativado com sucesso' : 'Usuário desativado com sucesso',
      active: updated.active,
    });
  } catch (error) {
    console.error('Erro ao alterar status do usuário:', error);
    return NextResponse.json({ error: 'Erro ao atualizar usuário' }, { status: 500 });
  }
}
