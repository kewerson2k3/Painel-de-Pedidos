import { NextRequest, NextResponse } from 'next/server';
import { readFile } from 'fs/promises';
import path from 'path';
import { getCurrentUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { canUserViewOrder, isAdminUser } from '@/lib/permissions';
import {
  getContentTypeForExtension,
  isValidStoredFilename,
  resolveStoredFilePath,
} from '@/lib/storage';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: { filename: string };
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const filename = decodeURIComponent(params.filename || '');
    if (!isValidStoredFilename(filename)) {
      return NextResponse.json({ error: 'Nome de arquivo inválido.' }, { status: 400 });
    }

    const filePath = resolveStoredFilePath(filename);
    if (!filePath) {
      return NextResponse.json({ error: 'Arquivo não encontrado.' }, { status: 404 });
    }

    // Verifica se o arquivo pertence a algum pedido e valida visibilidade do usuário
    const linkedOrders = await prisma.order.findMany({
      where: {
        OR: [
          { embarqueAttachment: { contains: filename } },
          { invoiceFiles: { contains: filename } },
          { boletoFiles: { contains: filename } },
        ],
      },
      select: {
        status: true,
        createdById: true,
        deletedAt: true,
        createdBy: {
          select: { id: true, departmentId: true },
        },
      },
    });

    if (linkedOrders.length > 0) {
      const hasActiveAccess = linkedOrders.some((order) => canUserViewOrder(user, order));
      if (!hasActiveAccess && !isAdminUser(user)) {
        return NextResponse.json(
          { error: 'Você não tem permissão para acessar este documento.' },
          { status: 403 }
        );
      }
    }

    const fileBuffer = await readFile(filePath);
    const ext = path.extname(filename).toLowerCase();
    const { mimeType, inlineAllowed } = getContentTypeForExtension(ext);

    const forceDownload = req.nextUrl.searchParams.get('download') === '1';
    const dispositionType = forceDownload || !inlineAllowed ? 'attachment' : 'inline';
    const safeDownloadName = filename.replace(/["\r\n]/g, '_');

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': mimeType,
        'Content-Disposition': `${dispositionType}; filename="${safeDownloadName}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch (error) {
    console.error('Erro ao servir arquivo:', error);
    return NextResponse.json({ error: 'Erro ao carregar arquivo.' }, { status: 500 });
  }
}
