'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Calendar,
  FileSpreadsheet,
  Tv,
} from 'lucide-react';
import { OrderItem } from '@/types';
import { STATUS_CONFIG } from '@/lib/constants';
import {
  canUserCreateOrder,
  isFaturamentoScopeViewer,
  isGlobalScopeViewer,
  isOperationalViewer,
} from '@/lib/permissions';
import { escapeCsvCell } from '@/lib/validation';
import { useAuth } from '@/components/AuthContext';
import { useToast } from '@/components/ToastProvider';
import AutoRefreshControl from '@/components/dashboard/AutoRefreshControl';
import PipelineCards from '@/components/dashboard/PipelineCards';
import OrdersFiltersBar, { SimpleUser } from '@/components/dashboard/OrdersFiltersBar';
import OrdersTable from '@/components/dashboard/OrdersTable';
import NewOrderModal from '@/components/NewOrderModal';
import OrderDetailModal from '@/components/OrderDetailModal';
import ActionWorkflowModal from '@/components/ActionWorkflowModal';
import CancelOrderModal from '@/components/CancelOrderModal';
import DeleteOrderModal from '@/components/DeleteOrderModal';
import ReturnOrderModal from '@/components/ReturnOrderModal';
import ResubmitOrderModal from '@/components/ResubmitOrderModal';
import EditOrderModal from '@/components/EditOrderModal';
import PdfViewerModal from '@/components/PdfViewerModal';
import { format } from 'date-fns';

export default function DashboardPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [users, setUsers] = useState<SimpleUser[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [counts, setCounts] = useState({
    aguardandoEmbarque: 0,
    aguardandoSeparacao: 0,
    aguardandoNotaFiscal: 0,
    faturados: 0,
    pendentesAjuste: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);

  // Filtros e debounce de busca
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [orderTypeFilter, setOrderTypeFilter] = useState('');
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedTab, setSelectedTab] = useState<string>('ALL');
  const [filtersReady, setFiltersReady] = useState(false);

  // Paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFilteredOrders, setTotalFilteredOrders] = useState(0);

  // Modais
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string } | null>(null);
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderToEdit, setOrderToEdit] = useState<OrderItem | null>(null);
  const [orderToCancel, setOrderToCancel] = useState<OrderItem | null>(null);
  const [orderToDelete, setOrderToDelete] = useState<OrderItem | null>(null);
  const [orderToReturn, setOrderToReturn] = useState<OrderItem | null>(null);
  const [orderToResubmit, setOrderToResubmit] = useState<OrderItem | null>(null);
  const [quickActionOrder, setQuickActionOrder] = useState<{
    order: OrderItem;
    action: 'EMBARQUE' | 'AUTORIZAR_FATURAMENTO' | 'EMITIR_NF';
  } | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  // Debounce de 350ms na busca textual
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Inicializa filtros a partir da URL (se houver) ou do perfil do usuário
  useEffect(() => {
    if (!currentUser || filtersReady) return;

    const urlParams = new URLSearchParams(window.location.search);
    const hasUrlFilters =
      urlParams.has('tab') ||
      urlParams.has('search') ||
      urlParams.has('userId') ||
      urlParams.has('orderType') ||
      urlParams.has('urgentOnly') ||
      urlParams.has('startDate') ||
      urlParams.has('endDate');

    if (hasUrlFilters) {
      const urlSearch = urlParams.get('search') || '';
      setSearchInput(urlSearch);
      setSearch(urlSearch);
      setSelectedTab(urlParams.get('tab') || 'ALL');
      setSelectedUserId(urlParams.get('userId') || '');
      setOrderTypeFilter(urlParams.get('orderType') || '');
      setUrgentOnly(urlParams.get('urgentOnly') === 'true');
      setStartDate(urlParams.get('startDate') || '');
      setEndDate(urlParams.get('endDate') || '');
      const urlPage = parseInt(urlParams.get('page') || '1', 10);
      setCurrentPage(Number.isFinite(urlPage) && urlPage > 0 ? urlPage : 1);
    } else if (isGlobalScopeViewer(currentUser)) {
      setSelectedUserId('');
      setSelectedTab('ALL');
    } else {
      setSelectedUserId(currentUser.id);
      if (isOperationalViewer(currentUser) || isFaturamentoScopeViewer(currentUser)) {
        setSelectedTab('queue');
      } else {
        setSelectedTab('ALL');
      }
    }

    setFiltersReady(true);
  }, [currentUser, filtersReady]);

  // Sincroniza filtros na URL sem recarregar
  useEffect(() => {
    if (!filtersReady) return;
    const params = new URLSearchParams();
    if (selectedTab) params.set('tab', selectedTab);
    if (selectedUserId) params.set('userId', selectedUserId);
    if (search.trim()) params.set('search', search.trim());
    if (orderTypeFilter) params.set('orderType', orderTypeFilter);
    if (urgentOnly) params.set('urgentOnly', 'true');
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (currentPage > 1) params.set('page', String(currentPage));

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, '', nextUrl);
  }, [
    filtersReady,
    selectedTab,
    selectedUserId,
    search,
    orderTypeFilter,
    urgentOnly,
    startDate,
    endDate,
    currentPage,
  ]);

  // Carrega usuários para seletor de filtro
  useEffect(() => {
    fetch('/api/users', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data.users) {
          setUsers(data.users);
        }
      })
      .catch((err) => console.error('Erro ao buscar usuários:', err));
  }, []);

  const fetchOrders = useCallback(
    async (isBackground = false) => {
      if (!filtersReady) return;

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (!isBackground) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (search.trim()) params.set('search', search.trim());
        if (selectedUserId) params.set('userId', selectedUserId);
        if (orderTypeFilter) params.set('orderType', orderTypeFilter);
        if (urgentOnly) params.set('urgentOnly', 'true');
        if (startDate) params.set('startDate', startDate);
        if (endDate) params.set('endDate', endDate);
        params.set('page', String(currentPage));
        params.set('limit', '10');

        if (selectedTab === 'queue') {
          params.set('queue', 'true');
        } else if (selectedTab !== 'ALL') {
          params.set('status', selectedTab);
        }

        const res = await fetch(`/api/orders?${params.toString()}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        const data = await res.json();
        if (res.ok) {
          setOrders(data.orders || []);
          if (data.counts) setCounts(data.counts);
          if (data.pagination) {
            setCurrentPage(data.pagination.page);
            setTotalPages(data.pagination.totalPages);
            setTotalFilteredOrders(data.pagination.totalOrders);
          }
        } else if (!isBackground) {
          toast.error(data.error || 'Erro ao carregar pedidos.');
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Erro ao buscar pedidos:', err);
          if (!isBackground) toast.error('Falha de comunicação ao listar pedidos.');
        }
      } finally {
        if (!isBackground && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [
      filtersReady,
      search,
      selectedTab,
      selectedUserId,
      orderTypeFilter,
      urgentOnly,
      startDate,
      endDate,
      currentPage,
      toast,
    ]
  );

  useEffect(() => {
    fetchOrders();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchOrders]);

  const handleSelectTab = (tab: string) => {
    setSelectedTab(tab);
    setCurrentPage(1);
  };

  const handleChangeUserId = (id: string) => {
    setSelectedUserId(id);
    setCurrentPage(1);
  };

  const handleChangeOrderType = (type: string) => {
    setOrderTypeFilter(type);
    setCurrentPage(1);
  };

  const handleToggleUrgentOnly = () => {
    setUrgentOnly((prev) => !prev);
    setCurrentPage(1);
  };

  const handleChangeSearchInput = (value: string) => {
    setSearchInput(value);
    setCurrentPage(1);
  };

  const handleClearAllFilters = () => {
    setSearchInput('');
    setSearch('');
    setOrderTypeFilter('');
    setUrgentOnly(false);
    setStartDate('');
    setEndDate('');
    setSelectedUserId('');
    setSelectedTab('ALL');
    setCurrentPage(1);
  };

  const handleExportExcel = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (selectedUserId) params.set('userId', selectedUserId);
      if (orderTypeFilter) params.set('orderType', orderTypeFilter);
      if (urgentOnly) params.set('urgentOnly', 'true');
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      if (selectedTab === 'queue') {
        params.set('queue', 'true');
      } else if (selectedTab !== 'ALL') {
        params.set('status', selectedTab);
      }
      params.set('all', 'true');

      const res = await fetch(`/api/orders?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      const exportList: OrderItem[] = data.orders || [];

      if (!res.ok) {
        toast.error(data.error || 'Erro ao buscar dados para exportação.');
        return;
      }

      if (exportList.length === 0) {
        toast.info('Não há pedidos disponíveis para exportação no filtro selecionado.');
        return;
      }

      const headers = [
        'Nº Pedido TOTVS',
        'Cliente / Razão Social',
        'Código Cliente',
        'Tipo de Pedido',
        'Urgente',
        'Status Atual',
        'Valor Total (R$)',
        'Solicitante',
        'Departamento Solicitante',
        'Data de Criação',
        'Romaneio',
        'Transportadora',
        'Data Embarque',
        'Usuário Embarque',
        'Anexo Embarque',
        'Peso',
        'Volume',
        'Data Separação',
        'Usuário Separação',
        'Nº Nota Fiscal',
        'Chave NF-e',
        'Data Nota Fiscal',
        'Usuário Faturamento',
        'Qtd Arquivos NF',
        'Qtd Boletos',
        'Observação de Separação',
        'Observação Fiscal',
        'Observação de Entrega',
        'Observações Gerais',
        'Motivo Devolução (se houver)',
      ];

      const rows = exportList.map((o) => {
        const statusCfg = STATUS_CONFIG[o.status] || { label: o.status };
        let nfsCount = 0;
        if (o.invoiceFiles) {
          try {
            const parsed = JSON.parse(o.invoiceFiles);
            if (Array.isArray(parsed)) nfsCount = parsed.length;
          } catch {}
        }
        let boletosCount = 0;
        if (o.boletoFiles) {
          try {
            const parsed = JSON.parse(o.boletoFiles);
            if (Array.isArray(parsed)) boletosCount = parsed.length;
          } catch {}
        }

        const formattedValue =
          o.orderValue !== null && o.orderValue !== undefined
            ? o.orderValue.toFixed(2).replace('.', ',')
            : '';

        return [
          escapeCsvCell(o.orderNumber),
          escapeCsvCell(o.customerName),
          escapeCsvCell(o.customerCode || ''),
          escapeCsvCell(o.orderType || 'Venda'),
          escapeCsvCell(o.isUrgent ? 'SIM' : 'NÃO'),
          escapeCsvCell(statusCfg.label),
          escapeCsvCell(formattedValue),
          escapeCsvCell(o.createdBy?.name || ''),
          escapeCsvCell(o.createdBy?.department?.name || ''),
          escapeCsvCell(o.createdAt ? format(new Date(o.createdAt), 'dd/MM/yyyy HH:mm:ss') : ''),
          escapeCsvCell(o.romaneio || ''),
          escapeCsvCell(o.carrier || ''),
          escapeCsvCell(o.embarqueDate ? format(new Date(o.embarqueDate), 'dd/MM/yyyy HH:mm:ss') : ''),
          escapeCsvCell(o.embarqueUserName || ''),
          escapeCsvCell(o.embarqueAttachment ? 'SIM' : 'NÃO'),
          escapeCsvCell(o.weight || ''),
          escapeCsvCell(o.volume || ''),
          escapeCsvCell(
            o.separationDate ? format(new Date(o.separationDate), 'dd/MM/yyyy HH:mm:ss') : ''
          ),
          escapeCsvCell(o.separationUserName || ''),
          escapeCsvCell(o.invoiceNumber || ''),
          escapeCsvCell(o.invoiceAccessKey || ''),
          escapeCsvCell(o.invoiceDate ? format(new Date(o.invoiceDate), 'dd/MM/yyyy HH:mm:ss') : ''),
          escapeCsvCell(o.invoiceUserName || ''),
          escapeCsvCell(nfsCount),
          escapeCsvCell(boletosCount),
          escapeCsvCell(o.separationNotes || ''),
          escapeCsvCell(o.fiscalNotes || ''),
          escapeCsvCell(o.deliveryNotes || ''),
          escapeCsvCell(o.generalNotes || ''),
          escapeCsvCell(o.returnReason || ''),
        ].join(';');
      });

      const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const nowStr = format(new Date(), 'yyyy-MM-dd_HHmm');
      link.setAttribute('download', `Relatorio_Pedidos_TOTVS_${nowStr}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(`Exportação concluída (${exportList.length} pedidos).`);
    } catch (err) {
      console.error('Erro ao exportar pedidos para Excel:', err);
      toast.error('Erro ao gerar relatório de pedidos.');
    } finally {
      setLoading(false);
    }
  };

  const hidePreFiscalStages =
    isFaturamentoScopeViewer(currentUser) && !currentUser?.permissions.viewAllStages;
  const canCreate = canUserCreateOrder(currentUser);

  const anyModalOpen = Boolean(
    isNewModalOpen ||
      selectedOrderId ||
      orderToEdit ||
      orderToCancel ||
      orderToDelete ||
      orderToReturn ||
      orderToResubmit ||
      quickActionOrder ||
      previewFile
  );

  const hasActiveFilters = Boolean(
    searchInput.trim() ||
      orderTypeFilter ||
      urgentOnly ||
      startDate ||
      endDate ||
      selectedUserId ||
      selectedTab !== 'ALL'
  );

  const handleBackgroundRefresh = useCallback(() => {
    fetchOrders(true);
  }, [fetchOrders]);

  return (
    <div className="space-y-7 animate-fadeIn">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs text-slate-500 dark:text-slate-400 font-medium mb-1">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Esteira em Tempo Real</span>
            <span>&bull;</span>
            <span>Fluxo Operacional TOTVS</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Painel de Pedidos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Gerencie e acompanhe a transição de status dos pedidos entre os setores.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <AutoRefreshControl
            intervalSeconds={20}
            pausedByModal={anyModalOpen}
            onRefresh={handleBackgroundRefresh}
          />

          <a
            href="/kiosk"
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir Modo TV em tela cheia (para monitor de expedição)"
            className="p-2.5 rounded-2xl border border-purple-200 dark:border-purple-800 bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-700 dark:text-purple-300 text-xs font-semibold shadow-xs transition flex items-center justify-center shrink-0"
          >
            <Tv className="h-4 w-4" />
          </a>

          <button
            type="button"
            onClick={() => fetchOrders()}
            title="Atualizar lista agora"
            className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition duration-150 flex items-center justify-center shrink-0"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#00a8cc]' : ''}`} />
          </button>

          <div className="flex items-center space-x-1.5 p-1 px-2.5 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xs text-xs text-slate-600 dark:text-slate-300">
            <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">De:</span>
            <input
              type="date"
              aria-label="Data inicial"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-transparent border-none text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            />
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Até:</span>
            <input
              type="date"
              aria-label="Data final"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-transparent border-none text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              setCurrentPage(1);
            }}
            disabled={!startDate && !endDate}
            title={
              startDate || endDate
                ? 'Zerar filtro de data e voltar a mostrar tudo novamente'
                : 'Nenhum filtro de data aplicado'
            }
            className={`px-3 py-2 rounded-2xl border text-xs font-semibold shadow-xs transition-all flex items-center space-x-1.5 shrink-0 ${
              startDate || endDate
                ? 'border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 ring-2 ring-amber-400/20 active:scale-95 cursor-pointer'
                : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-slate-400 dark:text-slate-600 opacity-50 cursor-not-allowed'
            }`}
          >
            <RotateCcw
              className={`h-3.5 w-3.5 ${startDate || endDate ? 'text-amber-600 dark:text-amber-400' : ''}`}
            />
            <span>Zerar Data</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            title="Exportar dados dos pedidos para Excel"
            className="px-3.5 py-2 rounded-2xl border border-emerald-300 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-semibold shadow-xs transition flex items-center space-x-1.5 shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span className="hidden sm:inline">Exportar Excel</span>
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="px-4 sm:px-5 py-2.5 bg-gradient-to-r from-[#163765] to-[#00a8cc] hover:from-[#112c52] hover:to-[#0092b3] text-white text-xs font-semibold rounded-2xl shadow-md shadow-cyan-900/10 hover:shadow-cyan-900/20 transition-all duration-200 flex items-center space-x-2 active:scale-[0.98] shrink-0"
            >
              <PlusCircle className="h-4 w-4" />
              <span>Novo Pedido TOTVS</span>
            </button>
          )}
        </div>
      </div>

      <PipelineCards
        counts={counts}
        selectedTab={selectedTab}
        hidePreFiscalStages={hidePreFiscalStages}
        onSelectTab={handleSelectTab}
      />

      <OrdersFiltersBar
        currentUser={currentUser}
        users={users}
        selectedTab={selectedTab}
        onSelectTab={handleSelectTab}
        selectedUserId={selectedUserId}
        onChangeUserId={handleChangeUserId}
        orderTypeFilter={orderTypeFilter}
        onChangeOrderType={handleChangeOrderType}
        urgentOnly={urgentOnly}
        onToggleUrgentOnly={handleToggleUrgentOnly}
        searchInput={searchInput}
        onChangeSearchInput={handleChangeSearchInput}
        hidePreFiscalStages={hidePreFiscalStages}
        hasActiveFilters={hasActiveFilters}
        onClearAllFilters={handleClearAllFilters}
        counts={counts}
      />

      <OrdersTable
        orders={orders}
        loading={loading}
        currentUser={currentUser}
        canCreateOrder={canCreate}
        currentPage={currentPage}
        totalPages={totalPages}
        totalFilteredOrders={totalFilteredOrders}
        onChangePage={setCurrentPage}
        onOpenNewModal={() => setIsNewModalOpen(true)}
        onSelectOrder={(id) => setSelectedOrderId(id)}
        onQuickAction={(order, action) => setQuickActionOrder({ order, action })}
        onReturnOrder={(order) => setOrderToReturn(order)}
        onResubmitOrder={(order) => setOrderToResubmit(order)}
        onEditOrder={(order) => setOrderToEdit(order)}
        onCancelOrder={(order) => setOrderToCancel(order)}
        onDeleteOrder={(order) => setOrderToDelete(order)}
        onPreviewFile={(file) => setPreviewFile(file)}
      />

      <NewOrderModal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        onSuccess={() => {
          toast.success('Pedido cadastrado na esteira!');
          fetchOrders();
        }}
      />

      <OrderDetailModal
        orderId={selectedOrderId}
        currentUser={currentUser}
        onClose={() => setSelectedOrderId(null)}
        onOrderUpdated={() => {
          fetchOrders();
        }}
      />

      <EditOrderModal
        isOpen={!!orderToEdit}
        order={orderToEdit}
        currentUser={currentUser}
        onClose={() => setOrderToEdit(null)}
        onSuccess={() => {
          toast.success('Alterações salvas com sucesso.');
          fetchOrders();
        }}
      />

      {quickActionOrder && (
        <ActionWorkflowModal
          isOpen={true}
          order={quickActionOrder.order}
          actionType={quickActionOrder.action}
          onClose={() => setQuickActionOrder(null)}
          onSuccess={() => {
            setQuickActionOrder(null);
            toast.success('Etapa atualizada com sucesso!');
            fetchOrders();
          }}
        />
      )}

      <CancelOrderModal
        isOpen={!!orderToCancel}
        order={orderToCancel}
        onClose={() => setOrderToCancel(null)}
        onSuccess={() => {
          toast.info('Pedido marcado como Cancelado.');
          fetchOrders();
        }}
      />

      <DeleteOrderModal
        isOpen={!!orderToDelete}
        order={orderToDelete}
        onClose={() => setOrderToDelete(null)}
        onSuccess={() => {
          toast.success('Pedido removido do painel.');
          fetchOrders();
        }}
      />

      <ReturnOrderModal
        isOpen={!!orderToReturn}
        order={orderToReturn}
        onClose={() => setOrderToReturn(null)}
        onSuccess={() => {
          toast.info('Pedido devolvido ao solicitante para ajuste.');
          fetchOrders();
        }}
      />

      <ResubmitOrderModal
        isOpen={!!orderToResubmit}
        order={orderToResubmit}
        onClose={() => setOrderToResubmit(null)}
        onSuccess={() => {
          toast.success('Pedido ajustado e reencaminhado!');
          fetchOrders();
        }}
        onRequestCancel={(o) => setOrderToCancel(o)}
        onRequestDelete={(o) => setOrderToDelete(o)}
      />

      <PdfViewerModal
        isOpen={!!previewFile}
        onClose={() => setPreviewFile(null)}
        fileUrl={previewFile?.url || null}
        fileName={previewFile?.name || null}
      />
    </div>
  );
}
