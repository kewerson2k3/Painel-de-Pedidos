import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { ensureSqlitePragmas, prisma } from '@/lib/prisma';
import { ORDER_STATUS } from '@/lib/constants';
import {
  canUserCreateOrder,
  isAdminUser,
  isFaturamentoScopeViewer,
  isGlobalScopeViewer,
  isOperationalViewer,
  isServiceOrderType,
  sanitizeOrderForUser,
} from '@/lib/permissions';
import {
  isValidOrderType,
  normalizeNullableText,
  normalizeOrderType,
  parseDateEndLocal,
  parseDateStartLocal,
  parseOptionalOrderValue,
} from '@/lib/validation';

export const dynamic = 'force-dynamic';

const MAX_PAGE_LIMIT = 100;
const MAX_EXPORT_LIMIT = 5000;
const MAX_KIOSK_LIMIT = 300;

export async function GET(req: NextRequest) {
  try {
    await ensureSqlitePragmas();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search') || '';
    const statusFilter = searchParams.get('status') || '';
    const queueOnly = searchParams.get('queue') === 'true';
    const kioskOnly = searchParams.get('kiosk') === 'true';
    const filterUserId = searchParams.get('userId') || '';
    const orderTypeFilter = searchParams.get('orderType') || '';
    const urgentOnly = searchParams.get('urgentOnly') === 'true';
    const startDate = searchParams.get('startDate') || '';
    const endDate = searchParams.get('endDate') || '';
    const pageParam = searchParams.get('page');
    const limitParam = searchParams.get('limit');
    const allParam = searchParams.get('all') === 'true';

    const page = Math.max(1, parseInt(pageParam || '1', 10) || 1);
    const limit = Math.min(
      MAX_PAGE_LIMIT,
      Math.max(1, parseInt(limitParam || '10', 10) || 10)
    );

    const isGlobal = isGlobalScopeViewer(user);
    const isOperational = isOperationalViewer(user);
    const isFaturamento = isFaturamentoScopeViewer(user);
    const faturamentoRestricted = isFaturamento && !user.permissions.viewAllStages;

    const whereConditions: any = {
      deletedAt: null,
    };

    const kioskStatuses = faturamentoRestricted
      ? [ORDER_STATUS.AGUARDANDO_NOTA_FISCAL]
      : [
          ORDER_STATUS.AGUARDANDO_EMBARQUE,
          ORDER_STATUS.AGUARDANDO_SEPARACAO,
          ORDER_STATUS.AGUARDANDO_NOTA_FISCAL,
        ];

    if (kioskOnly) {
      whereConditions.status = { in: kioskStatuses };
    } else if (faturamentoRestricted) {
      const allowedFat = [ORDER_STATUS.AGUARDANDO_NOTA_FISCAL, ORDER_STATUS.FATURADO];
      if (statusFilter && allowedFat.includes(statusFilter as any)) {
        whereConditions.status = statusFilter;
      } else {
        whereConditions.status = { in: allowedFat };
      }
    } else if (statusFilter && statusFilter !== 'ALL') {
      whereConditions.status = statusFilter;
    }

    if (search.trim()) {
      const term = search.trim();
      whereConditions.OR = [
        { orderNumber: { contains: term } },
        { customerName: { contains: term } },
        { customerCode: { contains: term } },
        { romaneio: { contains: term } },
        { carrier: { contains: term } },
        { invoiceNumber: { contains: term } },
        { invoiceAccessKey: { contains: term } },
      ];
    }

    if (orderTypeFilter && orderTypeFilter !== 'ALL') {
      whereConditions.orderType = orderTypeFilter;
    }

    if (urgentOnly) {
      whereConditions.isUrgent = true;
    }

    if (startDate.trim() || endDate.trim()) {
      const createdAtFilter: any = {};
      if (startDate.trim()) {
        const start = parseDateStartLocal(startDate);
        if (!start) {
          return NextResponse.json({ error: 'Data inicial inválida.' }, { status: 400 });
        }
        createdAtFilter.gte = start;
      }
      if (endDate.trim()) {
        const end = parseDateEndLocal(endDate);
        if (!end) {
          return NextResponse.json({ error: 'Data final inválida.' }, { status: 400 });
        }
        createdAtFilter.lte = end;
      }
      whereConditions.createdAt = createdAtFilter;
    }

    let targetUserFilter: any = null;
    if (filterUserId.trim()) {
      const targetUser = await prisma.user.findUnique({
        where: { id: filterUserId.trim() },
        include: { department: true },
      });

      if (targetUser) {
        const isTargetGlobal =
          targetUser.role === 'ADMIN' ||
          targetUser.department?.code === 'TI' ||
          targetUser.department?.code === 'GERENCIA_SUPERVISAO';

        if (!isTargetGlobal) {
          const isTargetLogistica =
            targetUser.department?.code === 'LOGISTICA' ||
            targetUser.department?.code === 'TRANSPORTE' ||
            targetUser.canEmbarcar;
          const isTargetAlmoxarifado =
            targetUser.department?.code === 'ALMOXARIFADO' ||
            targetUser.canSeparar;
          const isTargetFaturamento =
            targetUser.department?.code === 'FATURAMENTO' ||
            targetUser.canFaturar;
          const isTargetSolicitante =
            targetUser.department?.code === 'COMERCIAL' ||
            targetUser.department?.code === 'ASSISTENCIA_TECNICA' ||
            targetUser.department?.code === 'LICITACAO';

          const userConditions: any[] = [
            { createdById: targetUser.id },
            { embarqueUserId: targetUser.id },
            { separationUserId: targetUser.id },
            { invoiceUserId: targetUser.id },
          ];

          if (isTargetLogistica) {
            userConditions.push({ status: ORDER_STATUS.AGUARDANDO_EMBARQUE });
          }
          if (isTargetAlmoxarifado) {
            userConditions.push({ status: ORDER_STATUS.AGUARDANDO_SEPARACAO });
          }
          if (isTargetFaturamento) {
            userConditions.push({ status: ORDER_STATUS.AGUARDANDO_NOTA_FISCAL });
          }
          if (isTargetSolicitante) {
            userConditions.push({
              AND: [
                { status: ORDER_STATUS.PENDENTE_AJUSTE },
                { createdBy: { departmentId: targetUser.departmentId } },
              ],
            });
          }

          targetUserFilter = { OR: userConditions };
          whereConditions.AND = [...(whereConditions.AND || []), targetUserFilter];
        }
      }
    }

    if (!isGlobal) {
      if (queueOnly && !kioskOnly) {
        // Aba "Minha Fila": respeita departamento e permissões reais
        const queueStatuses: string[] = [];
        if (user.departmentCode === 'LOGISTICA' && user.permissions.canEmbarcar) {
          queueStatuses.push(ORDER_STATUS.AGUARDANDO_EMBARQUE);
        } else if (user.departmentCode === 'ALMOXARIFADO' && user.permissions.canSeparar) {
          queueStatuses.push(ORDER_STATUS.AGUARDANDO_SEPARACAO);
        } else if (user.departmentCode === 'FATURAMENTO' && user.permissions.canFaturar) {
          queueStatuses.push(ORDER_STATUS.AGUARDANDO_NOTA_FISCAL);
        } else {
          if (user.permissions.canEmbarcar) queueStatuses.push(ORDER_STATUS.AGUARDANDO_EMBARQUE);
          if (user.permissions.canSeparar) queueStatuses.push(ORDER_STATUS.AGUARDANDO_SEPARACAO);
          if (user.permissions.canFaturar) queueStatuses.push(ORDER_STATUS.AGUARDANDO_NOTA_FISCAL);
        }

        if (queueStatuses.length > 0) {
          whereConditions.status =
            queueStatuses.length === 1 ? queueStatuses[0] : { in: queueStatuses };
        } else if (user.departmentCode === 'TRANSPORTE') {
          whereConditions.status = {
            in: [ORDER_STATUS.AGUARDANDO_EMBARQUE, ORDER_STATUS.AGUARDANDO_SEPARACAO],
          };
        } else {
          // Setores solicitantes: pedidos ativos do setor (ou próprios)
          whereConditions.createdBy = user.permissions.viewAllStages
            ? { departmentId: user.departmentId }
            : { id: user.id };
          whereConditions.status = {
            in: [
              ORDER_STATUS.AGUARDANDO_EMBARQUE,
              ORDER_STATUS.AGUARDANDO_SEPARACAO,
              ORDER_STATUS.AGUARDANDO_NOTA_FISCAL,
              ORDER_STATUS.PENDENTE_AJUSTE,
            ],
          };
        }
      } else {
        const visibilityOr: any[] = [{ createdById: user.id }];

        if (isOperational) {
          if (user.permissions.viewAllStages) {
            visibilityOr.push({
              status: {
                in: [
                  ORDER_STATUS.AGUARDANDO_EMBARQUE,
                  ORDER_STATUS.AGUARDANDO_SEPARACAO,
                  ORDER_STATUS.AGUARDANDO_NOTA_FISCAL,
                  ORDER_STATUS.FATURADO,
                  ORDER_STATUS.PENDENTE_AJUSTE,
                ],
              },
            });
          } else {
            if (user.permissions.canEmbarcar) {
              visibilityOr.push({ status: ORDER_STATUS.AGUARDANDO_EMBARQUE });
            }
            if (user.permissions.canSeparar) {
              visibilityOr.push({ status: ORDER_STATUS.AGUARDANDO_SEPARACAO });
            }
          }
        } else if (isFaturamento) {
          if (user.permissions.viewAllStages) {
            visibilityOr.push({
              status: {
                in: [
                  ORDER_STATUS.AGUARDANDO_EMBARQUE,
                  ORDER_STATUS.AGUARDANDO_SEPARACAO,
                  ORDER_STATUS.AGUARDANDO_NOTA_FISCAL,
                  ORDER_STATUS.FATURADO,
                  ORDER_STATUS.PENDENTE_AJUSTE,
                ],
              },
            });
          } else {
            visibilityOr.push({
              status: { in: [ORDER_STATUS.AGUARDANDO_NOTA_FISCAL, ORDER_STATUS.FATURADO] },
            });
          }
        } else if (user.permissions.viewAllStages) {
          // Solicitantes veem todo o processo do próprio departamento
          visibilityOr.push({ createdBy: { departmentId: user.departmentId } });
        }

        whereConditions.AND = [...(whereConditions.AND || []), { OR: visibilityOr }];
      }
    } else if (queueOnly && !kioskOnly) {
      whereConditions.status = {
        in: [
          ORDER_STATUS.AGUARDANDO_EMBARQUE,
          ORDER_STATUS.AGUARDANDO_SEPARACAO,
          ORDER_STATUS.AGUARDANDO_NOTA_FISCAL,
          ORDER_STATUS.PENDENTE_AJUSTE,
        ],
      };
    }

    // Pedidos cancelados ficam visíveis apenas para o usuário criador ou ADMIN
    if (!isAdminUser(user)) {
      whereConditions.NOT = [
        ...(whereConditions.NOT || []),
        {
          AND: [
            { status: ORDER_STATUS.CANCELADO },
            { createdById: { not: user.id } },
          ],
        },
      ];
    }

    const totalOrders = kioskOnly
      ? 0
      : await prisma.order.count({
          where: whereConditions,
        });
    const totalPages = Math.ceil(totalOrders / limit) || 1;

    const findArgs: any = {
      where: whereConditions,
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            username: true,
            department: {
              select: { id: true, name: true, code: true },
            },
          },
        },
        history: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ isUrgent: 'desc' }, { createdAt: 'asc' }],
    };

    if (kioskOnly) {
      findArgs.take = MAX_KIOSK_LIMIT;
    } else if (allParam) {
      findArgs.take = MAX_EXPORT_LIMIT;
    } else {
      findArgs.skip = (page - 1) * limit;
      findArgs.take = limit;
    }

    const orders = await prisma.order.findMany(findArgs);
    const sanitizedOrders = orders.map((order) => sanitizeOrderForUser(order as any, user));

    if (kioskOnly) {
      return NextResponse.json({
        orders: sanitizedOrders,
      });
    }

    // Contadores para os cards do pipeline respeitando escopo, período e usuário filtrado
    let baseCountFilter: any = {
      deletedAt: null,
    };

    if (isGlobal || (isOperational && user.permissions.viewAllStages)) {
      // escopo global das etapas ativas
    } else if (isOperational) {
      const allowedOps: string[] = [];
      if (user.permissions.canEmbarcar) allowedOps.push(ORDER_STATUS.AGUARDANDO_EMBARQUE);
      if (user.permissions.canSeparar) allowedOps.push(ORDER_STATUS.AGUARDANDO_SEPARACAO);
      baseCountFilter.OR = [
        { createdById: user.id },
        ...(allowedOps.length > 0 ? [{ status: { in: allowedOps } }] : []),
      ];
    } else if (faturamentoRestricted) {
      baseCountFilter.status = {
        in: [ORDER_STATUS.AGUARDANDO_NOTA_FISCAL, ORDER_STATUS.FATURADO],
      };
    } else if (!isFaturamento) {
      baseCountFilter.createdBy = user.permissions.viewAllStages
        ? { departmentId: user.departmentId }
        : { id: user.id };
    }

    if (!isAdminUser(user)) {
      baseCountFilter.NOT = [
        ...(baseCountFilter.NOT || []),
        {
          AND: [
            { status: ORDER_STATUS.CANCELADO },
            { createdById: { not: user.id } },
          ],
        },
      ];
    }

    if (whereConditions.createdAt) {
      baseCountFilter.createdAt = whereConditions.createdAt;
    }

    if (targetUserFilter) {
      baseCountFilter.AND = [...(baseCountFilter.AND || []), targetUserFilter];
    }

    const [countEmbarque, countSeparacao, countFaturamento, countFaturados, countPendentes] =
      await Promise.all([
        faturamentoRestricted
          ? Promise.resolve(0)
          : prisma.order.count({
              where: { ...baseCountFilter, status: ORDER_STATUS.AGUARDANDO_EMBARQUE },
            }),
        faturamentoRestricted
          ? Promise.resolve(0)
          : prisma.order.count({
              where: { ...baseCountFilter, status: ORDER_STATUS.AGUARDANDO_SEPARACAO },
            }),
        prisma.order.count({
          where: { ...baseCountFilter, status: ORDER_STATUS.AGUARDANDO_NOTA_FISCAL },
        }),
        prisma.order.count({
          where: { ...baseCountFilter, status: ORDER_STATUS.FATURADO },
        }),
        faturamentoRestricted
          ? Promise.resolve(0)
          : prisma.order.count({
              where: { ...baseCountFilter, status: ORDER_STATUS.PENDENTE_AJUSTE },
            }),
      ]);

    return NextResponse.json({
      orders: sanitizedOrders,
      pagination: {
        page: allParam ? 1 : page,
        limit: allParam ? sanitizedOrders.length : limit,
        totalOrders,
        totalPages,
      },
      counts: {
        aguardandoEmbarque: countEmbarque,
        aguardandoSeparacao: countSeparacao,
        aguardandoNotaFiscal: countFaturamento,
        faturados: countFaturados,
        pendentesAjuste: countPendentes,
        total:
          countEmbarque +
          countSeparacao +
          countFaturamento +
          countFaturados +
          countPendentes,
      },
    });
  } catch (error) {
    console.error('Erro ao buscar pedidos:', error);
    return NextResponse.json({ error: 'Erro ao listar pedidos' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSqlitePragmas();
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    if (!canUserCreateOrder(user)) {
      return NextResponse.json(
        { error: 'Você não tem permissão para incluir novos pedidos no portal.' },
        { status: 403 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Payload JSON inválido.' }, { status: 400 });
    }

    const cleanOrderNumber =
      typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
    const cleanCustomerName =
      typeof body.customerName === 'string' ? body.customerName.trim() : '';

    if (!cleanOrderNumber || !cleanCustomerName) {
      return NextResponse.json(
        { error: 'Número do Pedido (TOTVS) e Nome do Cliente são obrigatórios' },
        { status: 400 }
      );
    }

    if (cleanOrderNumber.length > 50) {
      return NextResponse.json(
        { error: 'Número do Pedido deve ter no máximo 50 caracteres.' },
        { status: 400 }
      );
    }

    if (cleanCustomerName.length > 200) {
      return NextResponse.json(
        { error: 'Nome do Cliente deve ter no máximo 200 caracteres.' },
        { status: 400 }
      );
    }

    if (!isValidOrderType(body.orderType)) {
      return NextResponse.json({ error: 'Tipo de pedido inválido.' }, { status: 400 });
    }

    const parsedValue = parseOptionalOrderValue(body.orderValue);
    if (!parsedValue.valid) {
      return NextResponse.json({ error: parsedValue.error }, { status: 400 });
    }

    const existing = await prisma.order.findUnique({
      where: { orderNumber: cleanOrderNumber },
    });

    if (existing && !existing.deletedAt) {
      return NextResponse.json(
        { error: `O Pedido TOTVS nº ${cleanOrderNumber} já está cadastrado no sistema.` },
        { status: 409 }
      );
    }

    const effectiveOrderType = normalizeOrderType(body.orderType);
    const isService = isServiceOrderType(effectiveOrderType);
    const effectiveIsUrgent = Boolean(body.isUrgent);

    const initialStatus = isService
      ? ORDER_STATUS.AGUARDANDO_NOTA_FISCAL
      : ORDER_STATUS.AGUARDANDO_EMBARQUE;

    const effectiveSeparationNotes = isService
      ? null
      : normalizeNullableText(body.separationNotes);
    const effectiveDeliveryNotes = isService
      ? null
      : normalizeNullableText(body.deliveryNotes);
    const effectiveGeneralNotes = normalizeNullableText(body.generalNotes);
    const effectiveFiscalNotes = normalizeNullableText(body.fiscalNotes);
    const effectiveCustomerCode = normalizeNullableText(body.customerCode, 60);

    const historyNotes = isService
      ? effectiveIsUrgent
        ? `Pedido TOTVS nº ${cleanOrderNumber} (URGENTE - ${effectiveOrderType}) cadastrado no portal. Direcionado diretamente para Aguardando Nota Fiscal (Etapa 3).`
        : `Pedido TOTVS nº ${cleanOrderNumber} (${effectiveOrderType}) cadastrado no portal. Direcionado diretamente para Aguardando Nota Fiscal (Etapa 3).`
      : effectiveIsUrgent
        ? `Pedido TOTVS nº ${cleanOrderNumber} (URGENTE - ${effectiveOrderType}) cadastrado no portal. Aguardando Embarque.`
        : `Pedido TOTVS nº ${cleanOrderNumber} (${effectiveOrderType}) cadastrado no portal. Aguardando Embarque.`;

    const newOrder = await prisma.order.create({
      data: {
        orderNumber: cleanOrderNumber,
        customerName: cleanCustomerName,
        customerCode: effectiveCustomerCode,
        orderValue: parsedValue.value,
        orderType: effectiveOrderType,
        isUrgent: effectiveIsUrgent,
        separationNotes: effectiveSeparationNotes,
        generalNotes: effectiveGeneralNotes,
        fiscalNotes: effectiveFiscalNotes,
        deliveryNotes: effectiveDeliveryNotes,
        status: initialStatus,
        createdById: user.id,
        history: {
          create: {
            userId: user.id,
            userName: user.name,
            userDept: user.departmentName,
            action: 'CRIACAO',
            toStatus: initialStatus,
            notes: historyNotes,
          },
        },
      },
      include: {
        createdBy: {
          select: { id: true, name: true, username: true, department: true },
        },
        history: true,
      },
    });

    return NextResponse.json(
      { success: true, order: sanitizeOrderForUser(newOrder as any, user) },
      { status: 201 }
    );
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return NextResponse.json(
        { error: 'Este número de Pedido TOTVS já foi cadastrado.' },
        { status: 409 }
      );
    }
    console.error('Erro ao incluir pedido:', error);
    return NextResponse.json({ error: 'Erro interno ao cadastrar pedido' }, { status: 500 });
  }
}
