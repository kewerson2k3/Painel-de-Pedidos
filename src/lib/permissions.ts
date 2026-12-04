import { AuthUserPayload } from '@/lib/auth';
import { ORDER_STATUS } from '@/lib/constants';

export interface OrderPermissionContext {
  status: string;
  createdById: string;
  deletedAt?: Date | string | null;
  separationNotes?: string | null;
  fiscalNotes?: string | null;
  deliveryNotes?: string | null;
  generalNotes?: string | null;
  createdBy?: {
    id?: string;
    departmentId?: string;
    department?: {
      id?: string;
      code?: string;
    } | null;
  } | null;
}

export function isServiceOrderType(orderType?: string | null): boolean {
  const normalized = (orderType || '').trim().toLowerCase();
  return normalized === 'serviço' || normalized === 'servico';
}

export function isAdminUser(user?: AuthUserPayload | null): boolean {
  return user?.role === 'ADMIN';
}

export function isReadOnlySupervisor(user?: AuthUserPayload | null): boolean {
  return Boolean(user && user.departmentCode === 'GERENCIA_SUPERVISAO' && !isAdminUser(user));
}

export function isGlobalScopeViewer(user?: AuthUserPayload | null): boolean {
  if (!user) return false;
  return isAdminUser(user) || user.departmentCode === 'TI' || user.departmentCode === 'GERENCIA_SUPERVISAO';
}

export function isOperationalViewer(user?: AuthUserPayload | null): boolean {
  if (!user || isGlobalScopeViewer(user)) return false;
  return (
    user.departmentCode === 'LOGISTICA' ||
    user.departmentCode === 'ALMOXARIFADO' ||
    user.departmentCode === 'TRANSPORTE' ||
    Boolean(user.permissions?.canEmbarcar) ||
    Boolean(user.permissions?.canSeparar)
  );
}

export function isFaturamentoScopeViewer(user?: AuthUserPayload | null): boolean {
  if (!user || isGlobalScopeViewer(user) || isOperationalViewer(user)) return false;
  return user.departmentCode === 'FATURAMENTO' || Boolean(user.permissions?.canFaturar);
}

export function canUserCreateOrder(user?: AuthUserPayload | null): boolean {
  if (!user || isReadOnlySupervisor(user)) return false;
  return isAdminUser(user) || Boolean(user.permissions?.canCreateOrder);
}

export function canUserEmbarcar(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || isReadOnlySupervisor(user)) return false;
  if (order.status !== ORDER_STATUS.AGUARDANDO_EMBARQUE) return false;
  return isAdminUser(user) || Boolean(user.permissions?.canEmbarcar);
}

export function canUserSeparar(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || isReadOnlySupervisor(user)) return false;
  if (order.status !== ORDER_STATUS.AGUARDANDO_SEPARACAO) return false;
  return isAdminUser(user) || Boolean(user.permissions?.canSeparar);
}

export function canUserFaturar(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || isReadOnlySupervisor(user)) return false;
  if (order.status !== ORDER_STATUS.AGUARDANDO_NOTA_FISCAL) return false;
  return isAdminUser(user) || Boolean(user.permissions?.canFaturar);
}

export function canUserReturnOrder(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  return (
    canUserEmbarcar(user, order) ||
    canUserSeparar(user, order) ||
    canUserFaturar(user, order)
  );
}

export function canUserResubmitOrder(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || isReadOnlySupervisor(user)) return false;
  if (order.status !== ORDER_STATUS.PENDENTE_AJUSTE) return false;
  if (isAdminUser(user)) return true;
  if (order.createdById === user.id) return true;

  const creatorDeptId = order.createdBy?.departmentId || order.createdBy?.department?.id;
  return Boolean(creatorDeptId && creatorDeptId === user.departmentId && user.permissions?.canCreateOrder);
}

export function canUserEditOrder(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || isReadOnlySupervisor(user)) return false;
  if (order.status === ORDER_STATUS.FATURADO || order.status === ORDER_STATUS.CANCELADO) {
    return false;
  }
  if (isAdminUser(user)) return true;
  if (!user.permissions?.canEditOrder) return false;

  const creatorDeptId = order.createdBy?.departmentId || order.createdBy?.department?.id;
  return order.createdById === user.id || creatorDeptId === user.departmentId;
}

export function canUserCancelOrder(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || isReadOnlySupervisor(user)) return false;
  if (order.status === ORDER_STATUS.FATURADO || order.status === ORDER_STATUS.CANCELADO) {
    return false;
  }
  if (isAdminUser(user)) return true;
  return Boolean(user.permissions?.canCancelOrder && order.createdById === user.id);
}

export function canUserDeleteOrder(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || isReadOnlySupervisor(user)) return false;
  if (order.status === ORDER_STATUS.FATURADO) {
    return false;
  }
  if (isAdminUser(user)) return true;
  return Boolean(user.permissions?.canCancelOrder && order.createdById === user.id);
}

export function canUserViewOrder(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order || order.deletedAt) return false;

  if (order.status === ORDER_STATUS.CANCELADO && !isAdminUser(user) && order.createdById !== user.id) {
    return false;
  }

  if (isGlobalScopeViewer(user)) return true;
  if (order.createdById === user.id) return true;

  if (isOperationalViewer(user)) {
    if (user.permissions?.viewAllStages) return true;
    if (user.permissions?.canEmbarcar && order.status === ORDER_STATUS.AGUARDANDO_EMBARQUE) return true;
    if (user.permissions?.canSeparar && order.status === ORDER_STATUS.AGUARDANDO_SEPARACAO) return true;
    return false;
  }

  if (isFaturamentoScopeViewer(user)) {
    if (user.permissions?.viewAllStages) return true;
    return (
      order.status === ORDER_STATUS.AGUARDANDO_NOTA_FISCAL ||
      order.status === ORDER_STATUS.FATURADO
    );
  }

  // Setores solicitantes (Comercial, Assistência Técnica, Licitação, etc.)
  const creatorDeptId = order.createdBy?.departmentId || order.createdBy?.department?.id;
  if (creatorDeptId && creatorDeptId === user.departmentId && user.permissions?.viewAllStages) {
    return true;
  }

  return false;
}

export function canViewSeparationNotes(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order) return false;
  return (
    isAdminUser(user) ||
    order.createdById === user.id ||
    user.departmentCode === 'LOGISTICA' ||
    user.departmentCode === 'ALMOXARIFADO' ||
    Boolean(user.permissions?.canEmbarcar) ||
    Boolean(user.permissions?.canSeparar)
  );
}

export function canViewFiscalNotes(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order) return false;
  return (
    isAdminUser(user) ||
    order.createdById === user.id ||
    user.departmentCode === 'FATURAMENTO' ||
    Boolean(user.permissions?.canFaturar)
  );
}

export function canViewDeliveryNotes(
  user?: AuthUserPayload | null,
  order?: OrderPermissionContext | null
): boolean {
  if (!user || !order) return false;
  return (
    isAdminUser(user) ||
    order.createdById === user.id ||
    user.departmentCode === 'TRANSPORTE' ||
    user.departmentCode === 'LOGISTICA'
  );
}

/**
 * Mascara campos de observação sensíveis por departamento antes de retornar qualquer payload na API.
 */
export function sanitizeOrderForUser<T extends OrderPermissionContext>(
  order: T,
  user: AuthUserPayload
): T {
  const allowSeparation = canViewSeparationNotes(user, order);
  const allowFiscal = canViewFiscalNotes(user, order);
  const allowDelivery = canViewDeliveryNotes(user, order);

  // Evita vazamento em registros legados onde generalNotes foi gravado igual a separationNotes
  const hideLegacyCopiedGeneralNotes =
    !allowSeparation &&
    Boolean(order.generalNotes) &&
    Boolean(order.separationNotes) &&
    order.generalNotes === order.separationNotes;

  return {
    ...order,
    separationNotes: allowSeparation ? order.separationNotes : null,
    fiscalNotes: allowFiscal ? order.fiscalNotes : null,
    deliveryNotes: allowDelivery ? order.deliveryNotes : null,
    generalNotes: hideLegacyCopiedGeneralNotes ? null : order.generalNotes,
  };
}
