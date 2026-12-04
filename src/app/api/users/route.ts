import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureSqlitePragmas, prisma } from '@/lib/prisma';
import { isGlobalScopeViewer, isOperationalViewer } from '@/lib/permissions';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureSqlitePragmas();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const where: any = { active: true };

    if (!isGlobalScopeViewer(user)) {
      if (isOperationalViewer(user)) {
        where.department = {
          code: { in: ['LOGISTICA', 'ALMOXARIFADO', 'TRANSPORTE'] },
        };
      } else {
        where.departmentId = user.departmentId;
      }
    }

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        username: true,
        department: {
          select: { id: true, name: true, code: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ users });
  } catch (error) {
    console.error('Erro ao listar usuários:', error);
    return NextResponse.json({ error: 'Erro ao buscar lista de usuários' }, { status: 500 });
  }
}
