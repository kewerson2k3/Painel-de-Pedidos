'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Copy,
  Edit2,
  Eye,
  FileText,
  Package,
  Paperclip,
  PlusCircle,
  RotateCcw,
  Send,
  Trash2,
  Truck,
} from 'lucide-react';
import { OrderItem, UserSession } from '@/types';
import { ORDER_STATUS, STATUS_CONFIG } from '@/lib/constants';
import {
  canUserCancelOrder,
  canUserDeleteOrder,
  canUserEditOrder,
  canUserEmbarcar,
  canUserFaturar,
  canUserResubmitOrder,
  canUserReturnOrder,
  canUserSeparar,
  isServiceOrderType,
} from '@/lib/permissions';
import { format, formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface OrdersTableProps {
  orders: OrderItem[];
  loading: boolean;
  currentUser: UserSession | null;
  canCreateOrder: boolean;
  currentPage: number;
  totalPages: number;
  totalFilteredOrders: number;
  onChangePage: (page: number) => void;
  onOpenNewModal: () => void;
  onSelectOrder: (orderId: string) => void;
  onQuickAction: (
    order: OrderItem,
    action: 'EMBARQUE' | 'AUTORIZAR_FATURAMENTO' | 'EMITIR_NF'
  ) => void;
  onReturnOrder: (order: OrderItem) => void;
  onResubmitOrder: (order: OrderItem) => void;
  onEditOrder: (order: OrderItem) => void;
  onCancelOrder: (order: OrderItem) => void;
  onDeleteOrder: (order: OrderItem) => void;
  onPreviewFile: (file: { url: string; name: string }) => void;
}

export default function OrdersTable({
  orders,
  loading,
  currentUser,
  canCreateOrder,
  currentPage,
  totalPages,
  totalFilteredOrders,
  onChangePage,
  onOpenNewModal,
  onSelectOrder,
  onQuickAction,
  onReturnOrder,
  onResubmitOrder,
  onEditOrder,
  onCancelOrder,
  onDeleteOrder,
  onPreviewFile,
}: OrdersTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '-';
    try {
      return format(new Date(dateString), 'dd/MM/yyyy HH:mm', { locale: ptBR });
    } catch {
      return dateString;
    }
  };

  const formatRelative = (dateString?: string) => {
    if (!dateString) return '';
    try {
      return formatDistanceToNow(new Date(dateString), { addSuffix: true, locale: ptBR });
    } catch {
      return '';
    }
  };

  const getStageReferenceDate = (order: OrderItem): string | null => {
    switch (order.status) {
      case ORDER_STATUS.AGUARDANDO_EMBARQUE:
        return order.createdAt;
      case ORDER_STATUS.AGUARDANDO_SEPARACAO:
        return order.embarqueDate || order.createdAt;
      case ORDER_STATUS.AGUARDANDO_NOTA_FISCAL:
        return order.separationDate || order.embarqueDate || order.createdAt;
      case ORDER_STATUS.PENDENTE_AJUSTE:
        return order.returnDate || order.updatedAt;
      default:
        return null;
    }
  };

  const getStageElapsedInfo = (order: OrderItem) => {
    const refDate = getStageReferenceDate(order);
    if (!refDate) return null;
    const diffMs = Math.max(0, Date.now() - new Date(refDate).getTime());
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);
    const label =
      diffMinutes < 60
        ? `${diffMinutes}m na etapa`
        : diffHours < 24
          ? `${diffHours}h na etapa`
          : `${diffDays}d ${diffHours % 24}h na etapa`;
    return { label, delayed: diffHours >= 24 };
  };

  const getFirstFile = (jsonStr?: string | null): { url: string; name: string } | null => {
    if (!jsonStr) return null;
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0]?.url) {
        return parsed[0];
      }
    } catch {}
    return null;
  };

  const getQuickAction = (order: OrderItem) => {
    if (canUserEmbarcar(currentUser, order)) {
      return {
        label: 'Embarcar',
        action: 'EMBARQUE' as const,
        icon: <Truck className="h-3.5 w-3.5" />,
        color: 'bg-amber-600 hover:bg-amber-700 text-white shadow-xs shadow-amber-600/20',
      };
    }
    if (canUserSeparar(currentUser, order)) {
      return {
        label: 'Autorizar Faturamento',
        action: 'AUTORIZAR_FATURAMENTO' as const,
        icon: <CheckCircle2 className="h-3.5 w-3.5" />,
        color: 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs shadow-blue-600/20',
      };
    }
    if (canUserFaturar(currentUser, order)) {
      return {
        label: 'Emitir NF',
        action: 'EMITIR_NF' as const,
        icon: <FileText className="h-3.5 w-3.5" />,
        color: 'bg-purple-600 hover:bg-purple-700 text-white shadow-xs shadow-purple-600/20',
      };
    }
    return null;
  };

  const renderMiniStepper = (status: string, orderType?: string | null) => {
    const config = STATUS_CONFIG[status] || STATUS_CONFIG.AGUARDANDO_EMBARQUE;
    const currentStep = config.step;
    const isCanceled = status === ORDER_STATUS.CANCELADO;
    const isPendenteAjuste = status === ORDER_STATUS.PENDENTE_AJUSTE;
    const isService = isServiceOrderType(orderType);

    if (isCanceled) {
      return (
        <span className="text-[10px] text-red-600 dark:text-red-400 font-semibold bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 px-2 py-0.5 rounded-full inline-block text-center">
          Cancelado
        </span>
      );
    }

    if (isPendenteAjuste) {
      return (
        <span className="text-[10px] text-rose-700 dark:text-rose-400 font-semibold bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-2 py-0.5 rounded-full inline-flex items-center justify-center space-x-1">
          <AlertTriangle className="h-3 w-3 shrink-0 text-rose-600 dark:text-rose-400" />
          <span>Ajuste Necessário</span>
        </span>
      );
    }

    return (
      <div
        className="flex items-center justify-center space-x-1"
        title={
          isService
            ? `Serviço (Etapas 1 e 2 dispensadas) - ${config.label}`
            : `Etapa ${currentStep} de 4: ${config.label}`
        }
      >
        {[1, 2, 3, 4].map((step) => {
          const isSkipped = isService && (step === 1 || step === 2);
          const isCompleted = step < currentStep && !isSkipped;
          const isCurrent = step === currentStep;

          let bgClass = 'bg-slate-200 dark:bg-slate-700';
          if (isSkipped) {
            bgClass = 'bg-slate-300 dark:bg-slate-700/60 opacity-60';
          } else if (isCompleted) {
            bgClass = 'bg-emerald-500';
          } else if (isCurrent) {
            if (step === 1) bgClass = 'bg-amber-500 animate-pulse';
            if (step === 2) bgClass = 'bg-blue-500 animate-pulse';
            if (step === 3) bgClass = 'bg-purple-500 animate-pulse';
            if (step === 4) bgClass = 'bg-emerald-500';
          }

          return (
            <div
              key={step}
              className={`h-1.5 rounded-full transition-all ${
                isCurrent ? 'w-5' : 'w-2.5'
              } ${bgClass}`}
            />
          );
        })}
      </div>
    );
  };

  const renderStepSublabel = (order: OrderItem, step: number) => {
    if (order.status === ORDER_STATUS.PENDENTE_AJUSTE) {
      return 'Ação do Solicitante';
    }
    if (order.status === ORDER_STATUS.CANCELADO) {
      return 'Cancelado';
    }
    if (isServiceOrderType(order.orderType) && step >= 3) {
      return `Etapa ${step} de 4 (Serviço)`;
    }
    if (step > 0) {
      return `Etapa ${step} de 4`;
    }
    return '-';
  };

  const renderPaginationButtons = () => {
    if (totalPages <= 1) return null;

    const buttons = [];
    const maxVisibleButtons = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisibleButtons / 2));
    const endPage = Math.min(totalPages, startPage + maxVisibleButtons - 1);

    if (endPage - startPage + 1 < maxVisibleButtons) {
      startPage = Math.max(1, endPage - maxVisibleButtons + 1);
    }

    if (startPage > 1) {
      buttons.push(
        <button
          key={1}
          type="button"
          onClick={() => onChangePage(1)}
          className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
        >
          1
        </button>
      );
      if (startPage > 2) {
        buttons.push(
          <span key="ellipsis-start" className="px-1 text-slate-400 text-xs">
            ...
          </span>
        );
      }
    }

    for (let p = startPage; p <= endPage; p++) {
      const isCurrent = p === currentPage;
      buttons.push(
        <button
          key={p}
          type="button"
          onClick={() => onChangePage(p)}
          className={`w-7 h-7 rounded-lg text-xs font-bold transition ${
            isCurrent
              ? 'bg-[#00a8cc] text-white shadow-xs'
              : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          {p}
        </button>
      );
    }

    if (endPage < totalPages) {
      if (endPage < totalPages - 1) {
        buttons.push(
          <span key="ellipsis-end" className="px-1 text-slate-400 text-xs">
            ...
          </span>
        );
      }
      buttons.push(
        <button
          key={totalPages}
          type="button"
          onClick={() => onChangePage(totalPages)}
          className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition"
        >
          {totalPages}
        </button>
      );
    }

    return buttons;
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
      {loading ? (
        <div className="p-16 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 space-y-3">
          <div className="h-8 w-8 border-3 border-[#00a8cc] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium">Carregando esteira operacional...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="p-16 text-center text-slate-500 dark:text-slate-400 space-y-3">
          <div className="h-14 w-14 rounded-3xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-slate-400 dark:text-slate-500">
            <Package className="h-7 w-7" />
          </div>
          <div>
            <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Nenhum pedido encontrado
            </p>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
              Não há pedidos correspondentes ao filtro atual.
            </p>
          </div>
          {canCreateOrder && (
            <button
              type="button"
              onClick={onOpenNewModal}
              className="inline-flex items-center space-x-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-slate-800 text-white hover:bg-slate-800 dark:hover:bg-slate-700 transition shadow-xs"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Incluir Novo Pedido</span>
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-center border-collapse">
              <thead>
                <tr className="bg-slate-50/70 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  <th className="py-3.5 px-5 text-center">Data de Criação</th>
                  <th className="py-3.5 px-5 text-center">Pedido</th>
                  <th className="py-3.5 px-5 text-center">Cliente</th>
                  <th className="py-3.5 px-5 text-center">Progresso</th>
                  <th className="py-3.5 px-5 text-center">Status</th>
                  <th className="py-3.5 px-5 text-center">Solicitante</th>
                  <th className="py-3.5 px-5 text-center">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {orders.map((order) => {
                  const statusCfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.AGUARDANDO_EMBARQUE;
                  const quickAction = getQuickAction(order);
                  const isCopied = copiedId === order.id;
                  const canCancel = canUserCancelOrder(currentUser, order);
                  const canDelete = canUserDeleteOrder(currentUser, order);
                  const canEdit = canUserEditOrder(currentUser, order);
                  const canDevolver = canUserReturnOrder(currentUser, order);
                  const canResubmit = canUserResubmitOrder(currentUser, order);

                  const isBlinkingUrgent =
                    Boolean(order.isUrgent) &&
                    (order.status === ORDER_STATUS.AGUARDANDO_EMBARQUE ||
                      order.status === ORDER_STATUS.AGUARDANDO_SEPARACAO ||
                      order.status === ORDER_STATUS.AGUARDANDO_NOTA_FISCAL);
                  const firstInvoice = getFirstFile(order.invoiceFiles);
                  const firstBoleto = getFirstFile(order.boletoFiles);
                  const stageElapsed = getStageElapsedInfo(order);

                  return (
                    <tr
                      key={order.id}
                      onClick={() => onSelectOrder(order.id)}
                      className={`transition cursor-pointer group ${
                        isBlinkingUrgent
                          ? 'urgent-blinking-row ring-1 ring-rose-400/50'
                          : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-4 px-5 whitespace-nowrap text-center">
                        <div className="font-semibold text-slate-900 dark:text-slate-200">
                          {formatDate(order.createdAt)}
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
                          {formatRelative(order.createdAt)}
                        </div>
                      </td>

                      <td className="py-4 px-5 whitespace-nowrap text-center">
                        <div className="flex flex-col items-center justify-center space-y-1">
                          <div className="flex items-center justify-center space-x-1.5">
                            <span className="font-mono font-bold text-xs text-[#163765] dark:text-cyan-400 bg-blue-50/70 dark:bg-cyan-950/40 border border-blue-200/60 dark:border-cyan-800/60 px-2.5 py-1 rounded-lg">
                              #{order.orderNumber}
                            </span>
                            {order.isUrgent && (
                              <span
                                className={`px-1.5 py-0.5 text-[9px] font-extrabold uppercase rounded shadow-xs ${
                                  isBlinkingUrgent
                                    ? 'bg-rose-600 text-white animate-pulse'
                                    : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-800'
                                }`}
                                title="Pedido com Prioridade Máxima"
                              >
                                Urgente
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => copyToClipboard(order.orderNumber, order.id, e)}
                              title="Copiar número do pedido"
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition p-1"
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                          <div className="flex items-center justify-center space-x-1.5 mt-0.5">
                            {order.orderType && (
                              <span className="text-[10px] font-medium px-2 py-0.2 rounded-md bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700">
                                {order.orderType}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5 text-center">
                        <div className="text-center">
                          <div
                            className="font-semibold text-slate-900 dark:text-white max-w-[260px] truncate mx-auto"
                            title={order.customerName}
                          >
                            {order.customerName}
                          </div>
                          {order.customerCode && (
                            <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                              Cód: {order.customerCode}
                            </div>
                          )}
                          {order.status === ORDER_STATUS.PENDENTE_AJUSTE && order.returnReason && (
                            <div className="mt-1 flex items-center justify-center space-x-1 text-[10px] text-rose-600 dark:text-rose-400 font-medium">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              <span className="truncate max-w-[220px]" title={order.returnReason}>
                                Motivo: {order.returnReason}
                              </span>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-5 whitespace-nowrap text-center">
                        <div className="flex flex-col items-center justify-center space-y-1">
                          {renderMiniStepper(order.status, order.orderType)}
                          <div className="text-[10px] text-slate-400 dark:text-slate-500 text-center">
                            {renderStepSublabel(order, statusCfg.step)}
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-5 whitespace-nowrap text-center">
                        <div className="flex flex-col items-center space-y-1">
                          <span
                            className={`inline-flex items-center justify-center px-3 py-1 rounded-full text-[11px] font-semibold border ${statusCfg.bgColor} ${statusCfg.textColor} ${statusCfg.borderColor}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                                order.status === ORDER_STATUS.FATURADO
                                  ? 'bg-emerald-500'
                                  : order.status === ORDER_STATUS.AGUARDANDO_NOTA_FISCAL
                                    ? 'bg-purple-500'
                                    : order.status === ORDER_STATUS.AGUARDANDO_SEPARACAO
                                      ? 'bg-blue-500'
                                      : order.status === ORDER_STATUS.CANCELADO
                                        ? 'bg-red-500'
                                        : 'bg-amber-500 animate-pulse'
                              }`}
                            />
                            {statusCfg.label}
                          </span>
                          {stageElapsed && (
                            <span
                              className={`text-[10px] font-medium ${
                                stageElapsed.delayed
                                  ? 'text-amber-600 dark:text-amber-400 font-semibold'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {stageElapsed.label}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-4 px-5 whitespace-nowrap text-center">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {order.createdBy?.name || '-'}
                        </div>
                        <div className="text-[10px] text-slate-400 dark:text-slate-500">
                          {order.createdBy?.department?.name || 'Solicitante'}
                        </div>
                      </td>

                      <td
                        className="py-4 px-5 text-center whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center justify-center space-x-1.5">
                          {quickAction && (
                            <button
                              type="button"
                              onClick={() => onQuickAction(order, quickAction.action)}
                              className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition flex items-center space-x-1.5 active:scale-95 ${quickAction.color}`}
                            >
                              {quickAction.icon}
                              <span>{quickAction.label}</span>
                            </button>
                          )}

                          {canDevolver && (
                            <button
                              type="button"
                              onClick={() => onReturnOrder(order)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition flex items-center space-x-1"
                              title="Devolver pedido ao criador por apontamento de problema"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>Devolver</span>
                            </button>
                          )}

                          {canResubmit && (
                            <button
                              type="button"
                              onClick={() => onResubmitOrder(order)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition flex items-center space-x-1.5 shadow-sm active:scale-95"
                              title="Ajustar dados e reencaminhar pedido diretamente para a etapa de origem"
                            >
                              <Send className="h-3.5 w-3.5" />
                              <span>Ajustar</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectOrder(order.id)}
                            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition"
                            title="Ver histórico e detalhes do pedido"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onEditOrder(order)}
                              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition"
                              title="Editar dados do pedido"
                            >
                              <Edit2 className="h-4 w-4" />
                            </button>
                          )}

                          {order.embarqueAttachment && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewFile({
                                  url: order.embarqueAttachment!,
                                  name:
                                    order.embarqueAttachmentName ||
                                    `Romaneio_${order.orderNumber}`,
                                })
                              }
                              className="p-1.5 rounded-xl border border-blue-200 dark:border-blue-800/80 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-600 dark:text-blue-400 transition"
                              title={`Visualizar Anexo de Embarque (${
                                order.embarqueAttachmentName || 'Romaneio'
                              })`}
                            >
                              <Truck className="h-4 w-4" />
                            </button>
                          )}

                          {firstInvoice && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewFile({
                                  url: firstInvoice.url,
                                  name:
                                    firstInvoice.name ||
                                    `NF_${order.invoiceNumber || order.orderNumber}`,
                                })
                              }
                              className="p-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 transition"
                              title={`Visualizar Nota Fiscal (${
                                firstInvoice.name || order.invoiceNumber
                              })`}
                            >
                              <FileText className="h-4 w-4" />
                            </button>
                          )}

                          {firstBoleto && (
                            <button
                              type="button"
                              onClick={() =>
                                onPreviewFile({
                                  url: firstBoleto.url,
                                  name: firstBoleto.name || `Boleto_${order.orderNumber}`,
                                })
                              }
                              className="p-1.5 rounded-xl border border-purple-200 dark:border-purple-800/80 hover:bg-purple-50 dark:hover:bg-purple-950/40 text-purple-600 dark:text-purple-400 transition"
                              title={`Visualizar Boleto Bancário (${firstBoleto.name})`}
                            >
                              <Paperclip className="h-4 w-4" />
                            </button>
                          )}

                          {canCancel && (
                            <button
                              type="button"
                              onClick={() => onCancelOrder(order)}
                              className="p-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-600 dark:text-amber-400 transition"
                              title="Cancelar pedido (ficará visível apenas para você)"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteOrder(order)}
                              className="p-1.5 rounded-xl border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 transition"
                              title="Excluir pedido do painel"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {totalFilteredOrders === 0 ? (
                <span>Nenhum pedido encontrado</span>
              ) : (
                <span>
                  Mostrando{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {(currentPage - 1) * 10 + 1}
                  </strong>{' '}
                  a{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {Math.min(currentPage * 10, totalFilteredOrders)}
                  </strong>{' '}
                  de{' '}
                  <strong className="font-semibold text-slate-800 dark:text-slate-200">
                    {totalFilteredOrders}
                  </strong>{' '}
                  pedidos
                </span>
              )}
            </div>

            {totalPages > 1 && (
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => onChangePage(1)}
                  disabled={currentPage === 1}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                  title="Primeira página"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onChangePage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 transition flex items-center space-x-1"
                  title="Página anterior"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Anterior</span>
                </button>

                <div className="flex items-center space-x-1">{renderPaginationButtons()}</div>

                <button
                  type="button"
                  onClick={() => onChangePage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage === totalPages}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 transition flex items-center space-x-1"
                  title="Próxima página"
                >
                  <span className="hidden sm:inline">Próxima</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => onChangePage(totalPages)}
                  disabled={currentPage === totalPages}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-700 transition"
                  title="Última página"
                >
                  <ChevronsRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
