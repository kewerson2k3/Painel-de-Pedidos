import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureSqlitePragmas, prisma } from '@/lib/prisma';
import { ORDER_STATUS } from '@/lib/constants';
import {
  canUserCancelOrder,
  canUserDeleteOrder,
  canUserEditOrder,
  canUserEmbarcar,
  canUserFaturar,
  canUserResubmitOrder,
  canUserReturnOrder,
  canUserSeparar,
  canUserViewOrder,
  isReadOnlySupervisor,
  isServiceOrderType,
  sanitizeOrderForUser,
} from '@/lib/permissions';
import {
  isValidNfeAccessKey,
  isValidOrderType,
  normalizeNullableText,
  normalizeOrderType,
  parseOptionalOrderValue,
  sanitizeAttachmentArray,
} from '@/lib/validation';

export const dynamic = 'force-dynamic';

interface RouteContext {
  params: { id: string };
}

export async function GET(req: NextRequest, { params }: RouteContext) {
  try {
    await ensureSqlitePragmas();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const order = await prisma.order.findUnique({
      where: { id: params.id },
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            username: true,
            departmentId: true,
            department: true,
          },
        },
        history: {
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!order || order.deletedAt) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 });
    }

    if (!canUserViewOrder(user, order)) {
      return NextResponse.json(
        { error: 'Você não tem permissão para visualizar este pedido.' },
        { status: 403 }
      );
    }

    return NextResponse.json({ order: sanitizeOrderForUser(order, user) });
  } catch (error) {
    console.error('Erro ao buscar detalhes do pedido:', error);
    return NextResponse.json({ error: 'Erro interno ao buscar pedido' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  try {
    await ensureSqlitePragmas();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    if (isReadOnlySupervisor(user)) {
      return NextResponse.json(
        {
          error:
            'Gerência/Supervisão possui apenas permissão de visualização e não pode alterar pedidos.',
        },
        { status: 403 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id: params.id },
      include: {
        createdBy: {
          select: { id: true, departmentId: true, department: true },
        },
      },
    });

    if (!order || order.deletedAt) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 });
    }

    let body: Record<string, any>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
    }

    const action = typeof body.action === 'string' ? body.action.trim() : '';
    const payload = (body.payload && typeof body.payload === 'object' ? body.payload : {}) as Record<
      string,
      any
    >;

    let newStatus = order.status;
    let actionLabel = '';
    let historyNotes = '';
    const updateData: any = {};

    switch (action) {
      case 'EMBARQUE': {
        if (order.status !== ORDER_STATUS.AGUARDANDO_EMBARQUE) {
          return NextResponse.json(
            { error: 'Este pedido não está na etapa "Aguardando Embarque".' },
            { status: 400 }
          );
        }
        if (!canUserEmbarcar(user, order)) {
          return NextResponse.json(
            { error: 'Você não tem permissão para realizar o embarque deste pedido.' },
            { status: 403 }
          );
        }

        const romaneio = normalizeNullableText(payload.romaneio, 120);
        if (!romaneio) {
          return NextResponse.json(
            { error: 'O preenchimento do campo Romaneio é obrigatório para realizar o embarque.' },
            { status: 400 }
          );
        }

        const embarqueUrl = normalizeNullableText(payload.embarqueAttachment, 500);
        if (
          embarqueUrl &&
          !embarqueUrl.startsWith('/api/files/') &&
          !embarqueUrl.startsWith('/uploads/')
        ) {
          return NextResponse.json({ error: 'URL de anexo inválida.' }, { status: 400 });
        }

        newStatus = ORDER_STATUS.AGUARDANDO_SEPARACAO;
        actionLabel = 'EMBARQUE';

        updateData.status = newStatus;
        updateData.embarqueDate = new Date();
        updateData.romaneio = romaneio;
        updateData.embarqueAttachment = embarqueUrl;
        updateData.embarqueAttachmentName = embarqueUrl
          ? normalizeNullableText(payload.embarqueAttachmentName, 200)
          : null;
        updateData.carrier = normalizeNullableText(payload.carrier, 120);
        updateData.vehiclePlate = normalizeNullableText(payload.vehiclePlate, 60);
        updateData.driverName = normalizeNullableText(payload.driverName, 120);
        updateData.embarqueNotes = normalizeNullableText(payload.embarqueNotes);
        if (payload.separationNotes !== undefined) {
          updateData.separationNotes = normalizeNullableText(payload.separationNotes);
        }
        updateData.embarqueUserId = user.id;
        updateData.embarqueUserName = user.name;

        historyNotes =
          updateData.embarqueNotes ||
          `Embarque confirmado (Romaneio: ${romaneio}${updateData.carrier ? ` | Transp: ${updateData.carrier}` : ''}).`;
        break;
      }

      case 'AUTORIZAR_FATURAMENTO': {
        if (order.status !== ORDER_STATUS.AGUARDANDO_SEPARACAO) {
          return NextResponse.json(
            { error: 'Este pedido não está na etapa "Aguardando Separação".' },
            { status: 400 }
          );
        }
        if (!canUserSeparar(user, order)) {
          return NextResponse.json(
            { error: 'Você não tem permissão para autorizar faturamento / separar pedido.' },
            { status: 403 }
          );
        }

        const weight = normalizeNullableText(payload.weight, 60);
        const volume = normalizeNullableText(payload.volume, 100);
        if (!weight) {
          return NextResponse.json(
            { error: 'O preenchimento do campo Peso é obrigatório.' },
            { status: 400 }
          );
        }
        if (!volume) {
          return NextResponse.json(
            { error: 'O preenchimento do campo Volume é obrigatório.' },
            { status: 400 }
          );
        }

        newStatus = ORDER_STATUS.AGUARDANDO_NOTA_FISCAL;
        actionLabel = 'AUTORIZAR_FATURAMENTO';

        updateData.status = newStatus;
        updateData.separationDate = new Date();
        updateData.weight = weight;
        updateData.volume = volume;
        updateData.inspectorName = normalizeNullableText(payload.inspectorName, 120) || user.name;
        if (payload.separationNotes !== undefined) {
          updateData.separationNotes = normalizeNullableText(payload.separationNotes);
        }
        updateData.separationUserId = user.id;
        updateData.separationUserName = user.name;

        historyNotes =
          normalizeNullableText(payload.separationNotes) ||
          `Separação concluída (Peso: ${weight} | Volume: ${volume}). Faturamento autorizado.`;
        break;
      }

      case 'EMITIR_NF': {
        if (order.status !== ORDER_STATUS.AGUARDANDO_NOTA_FISCAL) {
          return NextResponse.json(
            { error: 'Este pedido não está na etapa "Aguardando Nota Fiscal".' },
            { status: 400 }
          );
        }
        if (!canUserFaturar(user, order)) {
          return NextResponse.json(
            { error: 'Você não tem permissão para emitir Nota Fiscal / faturar pedidos.' },
            { status: 403 }
          );
        }

        const invoiceNumber = normalizeNullableText(payload.invoiceNumber, 60);
        if (!invoiceNumber) {
          return NextResponse.json(
            { error: 'O número da Nota Fiscal é obrigatório.' },
            { status: 400 }
          );
        }

        const rawKey = normalizeNullableText(payload.invoiceAccessKey, 60)?.replace(/\s+/g, '') || null;
        if (rawKey && !isValidNfeAccessKey(rawKey)) {
          return NextResponse.json(
            { error: 'A Chave de Acesso da NF-e deve conter exatamente 44 dígitos numéricos.' },
            { status: 400 }
          );
        }

        newStatus = ORDER_STATUS.FATURADO;
        actionLabel = 'EMITIR_NF';

        updateData.status = newStatus;
        updateData.invoiceNumber = invoiceNumber;
        updateData.invoiceAccessKey = rawKey;
        if (payload.fiscalNotes !== undefined) {
          updateData.fiscalNotes = normalizeNullableText(payload.fiscalNotes);
        }
        if (payload.invoiceFiles !== undefined) {
          updateData.invoiceFiles = JSON.stringify(sanitizeAttachmentArray(payload.invoiceFiles));
        }
        if (payload.boletoFiles !== undefined) {
          updateData.boletoFiles = JSON.stringify(sanitizeAttachmentArray(payload.boletoFiles));
        }
        updateData.invoiceNotes = normalizeNullableText(payload.invoiceNotes);
        updateData.invoiceDate = new Date();
        updateData.invoiceUserId = user.id;
        updateData.invoiceUserName = user.name;

        historyNotes =
          updateData.invoiceNotes || `Nota Fiscal nº ${invoiceNumber} emitida. Pedido faturado.`;
        break;
      }

      case 'DEVOLVER': {
        if (!canUserReturnOrder(user, order)) {
          return NextResponse.json(
            { error: 'Você não tem permissão para apontar divergência nesta etapa do pedido.' },
            { status: 403 }
          );
        }

        const returnReason = normalizeNullableText(payload.reason ?? body.reason);
        if (!returnReason) {
          return NextResponse.json(
            { error: 'O motivo da devolução / divergência é obrigatório.' },
            { status: 400 }
          );
        }

        newStatus = ORDER_STATUS.PENDENTE_AJUSTE;
        actionLabel = 'DEVOLUCAO_DIVERGENCIA';

        updateData.status = newStatus;
        updateData.returnReason = returnReason;
        updateData.returnOriginStage = order.status;
        updateData.returnUserId = user.id;
        updateData.returnUserName = user.name;
        updateData.returnUserDept = user.departmentName;
        updateData.returnDate = new Date();

        historyNotes = `Devolvido ao solicitante: ${returnReason}`;
        break;
      }

      case 'REENCAMINHAR': {
        if (order.status !== ORDER_STATUS.PENDENTE_AJUSTE) {
          return NextResponse.json(
            { error: 'Apenas pedidos com status "Pendente de Ajuste" podem ser reencaminhados.' },
            { status: 400 }
          );
        }

        if (!canUserResubmitOrder(user, order)) {
          return NextResponse.json(
            { error: 'Você não tem permissão para ajustar e reencaminhar este pedido.' },
            { status: 403 }
          );
        }

        const targetStage = order.returnOriginStage || ORDER_STATUS.AGUARDANDO_EMBARQUE;
        newStatus = targetStage;
        actionLabel = 'REENCAMINHAMENTO';

        const resNotes = normalizeNullableText(payload.resolutionNotes ?? body.resolutionNotes);
        updateData.status = newStatus;
        updateData.returnResolutionNotes = resNotes || 'Ajustes efetuados pelo solicitante.';

        const custName = payload.customerName ?? body.customerName;
        if (custName !== undefined) {
          const cleanCust = normalizeNullableText(custName, 200);
          if (!cleanCust) {
            return NextResponse.json(
              { error: 'O nome do cliente não pode ficar vazio.' },
              { status: 400 }
            );
          }
          updateData.customerName = cleanCust;
        }

        const custCode = payload.customerCode ?? body.customerCode;
        if (custCode !== undefined) {
          updateData.customerCode = normalizeNullableText(custCode, 60);
        }

        if (payload.orderValue !== undefined) {
          const parsedVal = parseOptionalOrderValue(payload.orderValue);
          if (!parsedVal.valid) {
            return NextResponse.json({ error: parsedVal.error }, { status: 400 });
          }
          updateData.orderValue = parsedVal.value;
        }

        if (payload.isUrgent !== undefined) {
          updateData.isUrgent = Boolean(payload.isUrgent);
        }

        const genNotes =
          payload.generalNotes ?? payload.notes ?? body.generalNotes ?? body.notes;
        if (genNotes !== undefined) {
          updateData.generalNotes = normalizeNullableText(genNotes);
        }
        if (payload.separationNotes !== undefined) {
          updateData.separationNotes = isServiceOrderType(order.orderType)
            ? null
            : normalizeNullableText(payload.separationNotes);
        }
        if (payload.fiscalNotes !== undefined) {
          updateData.fiscalNotes = normalizeNullableText(payload.fiscalNotes);
        }
        if (payload.deliveryNotes !== undefined) {
          updateData.deliveryNotes = isServiceOrderType(order.orderType)
            ? null
            : normalizeNullableText(payload.deliveryNotes);
        }

        historyNotes = updateData.returnResolutionNotes;
        break;
      }

      case 'CANCELAR': {
        if (order.status === ORDER_STATUS.FATURADO || order.status === ORDER_STATUS.CANCELADO) {
          return NextResponse.json(
            { error: 'Este pedido não pode ser cancelado no status atual.' },
            { status: 400 }
          );
        }

        if (!canUserCancelOrder(user, order)) {
          return NextResponse.json(
            { error: 'Você não tem permissão para cancelar este pedido.' },
            { status: 403 }
          );
        }

        newStatus = ORDER_STATUS.CANCELADO;
        actionLabel = 'CANCELAMENTO';
        updateData.status = newStatus;
        historyNotes = normalizeNullableText(payload.reason ?? body.reason) || 'Pedido cancelado pelo solicitante.';
        break;
      }

      case 'EDITAR': {
        if (order.status === ORDER_STATUS.FATURADO || order.status === ORDER_STATUS.CANCELADO) {
          return NextResponse.json(
            { error: 'Pedidos faturados ou cancelados não podem ser editados.' },
            { status: 400 }
          );
        }

        if (!canUserEditOrder(user, order)) {
          return NextResponse.json(
            { error: 'Você não tem permissão para editar dados deste pedido.' },
            { status: 403 }
          );
        }

        actionLabel = 'EDICAO';

        if (payload.customerName !== undefined) {
          const cleanName = normalizeNullableText(payload.customerName, 200);
          if (!cleanName) {
            return NextResponse.json(
              { error: 'Nome / Razão Social do cliente é obrigatório.' },
              { status: 400 }
            );
          }
          updateData.customerName = cleanName;
        }

        if (payload.customerCode !== undefined) {
          updateData.customerCode = normalizeNullableText(payload.customerCode, 60);
        }

        if (payload.orderType !== undefined) {
          if (!isValidOrderType(payload.orderType)) {
            return NextResponse.json({ error: 'Tipo de pedido inválido.' }, { status: 400 });
          }
          updateData.orderType = normalizeOrderType(payload.orderType);
        }

        if (payload.orderValue !== undefined) {
          const parsedVal = parseOptionalOrderValue(payload.orderValue);
          if (!parsedVal.valid) {
            return NextResponse.json({ error: parsedVal.error }, { status: 400 });
          }
          updateData.orderValue = parsedVal.value;
        }

        if (payload.isUrgent !== undefined) {
          updateData.isUrgent = Boolean(payload.isUrgent);
        }

        const effectiveIsService = isServiceOrderType(updateData.orderType || order.orderType);

        if (payload.generalNotes !== undefined) {
          updateData.generalNotes = normalizeNullableText(payload.generalNotes);
        }
        if (payload.separationNotes !== undefined) {
          updateData.separationNotes = effectiveIsService
            ? null
            : normalizeNullableText(payload.separationNotes);
        }
        if (payload.fiscalNotes !== undefined) {
          updateData.fiscalNotes = normalizeNullableText(payload.fiscalNotes);
        }
        if (payload.deliveryNotes !== undefined) {
          updateData.deliveryNotes = effectiveIsService
            ? null
            : normalizeNullableText(payload.deliveryNotes);
        }

        if (Object.keys(updateData).length === 0) {
          return NextResponse.json(
            { error: 'Nenhuma alteração informada.' },
            { status: 400 }
          );
        }

        historyNotes =
          normalizeNullableText(payload.notes) ||
          'Dados gerais ou observações do pedido atualizados.';
        break;
      }

      default:
        return NextResponse.json({ error: 'Ação de workflow desconhecida.' }, { status: 400 });
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      // Controle de concorrência otimista: garante que ninguém alterou o status no meio tempo
      const updateResult = await tx.order.updateMany({
        where: {
          id: params.id,
          status: order.status,
          deletedAt: null,
        },
        data: updateData,
      });

      if (updateResult.count === 0) {
        return null;
      }

      await tx.orderHistory.create({
        data: {
          orderId: params.id,
          userId: user.id,
          userName: user.name,
          userDept: user.departmentName,
          action: actionLabel,
          fromStatus: order.status,
          toStatus: newStatus,
          notes: historyNotes || 'Transição de status executada.',
        },
      });

      return tx.order.findUnique({
        where: { id: params.id },
        include: {
          createdBy: {
            select: {
              id: true,
              name: true,
              username: true,
              departmentId: true,
              department: true,
            },
          },
          history: {
            orderBy: { createdAt: 'asc' },
          },
        },
      });
    });

    if (!updatedOrder) {
      return NextResponse.json(
        {
          error:
            'Este pedido foi alterado simultaneamente por outro usuário. Atualize a tela e tente novamente.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      order: sanitizeOrderForUser(updatedOrder, user),
    });
  } catch (error) {
    console.error('Erro na ação de workflow:', error);
    return NextResponse.json(
      { error: 'Erro interno ao processar etapa do pedido.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest, { params }: RouteContext) {
  try {
    await ensureSqlitePragmas();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    if (isReadOnlySupervisor(user)) {
      return NextResponse.json(
        {
          error:
            'Gerência/Supervisão possui apenas permissão de visualização e não pode excluir pedidos.',
        },
        { status: 403 }
      );
    }

    const order = await prisma.order.findUnique({
      where: { id: params.id },
      include: {
        createdBy: {
          select: { id: true, departmentId: true },
        },
      },
    });

    if (!order || order.deletedAt) {
      return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 });
    }

    if (order.status === ORDER_STATUS.FATURADO) {
      return NextResponse.json(
        { error: 'Pedidos faturados não podem ser excluídos.' },
        { status: 400 }
      );
    }

    if (!canUserDeleteOrder(user, order)) {
      return NextResponse.json(
        { error: 'Você não tem permissão para excluir este pedido.' },
        { status: 403 }
      );
    }

    const deletedSuffix = `__DEL_${order.id.slice(-6)}_${Date.now()}`;

    await prisma.$transaction(async (tx) => {
      const res = await tx.order.updateMany({
        where: { id: params.id, deletedAt: null },
        data: {
          deletedAt: new Date(),
          deletedById: user.id,
          deletedByName: user.name,
          // Libera o número do pedido TOTVS para eventual recadastro mantendo integridade histórica
          orderNumber: `${order.orderNumber}${deletedSuffix}`,
        },
      });

      if (res.count > 0) {
        await tx.orderHistory.create({
          data: {
            orderId: params.id,
            userId: user.id,
            userName: user.name,
            userDept: user.departmentName,
            action: 'EXCLUSAO',
            fromStatus: order.status,
            toStatus: order.status,
            notes: `Pedido TOTVS nº ${order.orderNumber} excluído por ${user.name}.`,
          },
        });
      }
    });

    return NextResponse.json({
      success: true,
      message: 'Pedido excluído com sucesso (auditoria preservada).',
    });
  } catch (error) {
    console.error('Erro ao excluir pedido:', error);
    return NextResponse.json({ error: 'Erro interno ao excluir pedido.' }, { status: 500 });
  }
}
