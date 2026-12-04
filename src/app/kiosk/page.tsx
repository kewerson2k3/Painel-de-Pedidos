'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Tv,
  Clock,
  Maximize2,
  Minimize2,
  RefreshCw,
  ArrowLeft,
  Truck,
  CheckCircle2,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import Link from 'next/link';
import { OrderItem } from '@/types';
import { ORDER_STATUS } from '@/lib/constants';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function KioskPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [countdown, setCountdown] = useState(15);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const fetchKioskOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/orders?kiosk=true', { cache: 'no-store' });
      if (res.status === 401) {
        router.push('/login?redirect=/kiosk');
        return;
      }
      const data = await res.json();
      if (res.ok && data.orders) {
        setOrders(data.orders);
      }
    } catch (err) {
      console.error('Erro ao buscar pedidos no Modo TV:', err);
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    fetchKioskOrders();
  }, [fetchKioskOrders]);

  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden) return;
      setCountdown((prev) => {
        if (prev <= 1) {
          fetchKioskOrders();
          return 15;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [fetchKioskOrders]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => {});
    } else {
      document
        .exitFullscreen()
        .then(() => setIsFullscreen(false))
        .catch(() => {});
    }
  };

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const getElapsed = (dateString?: string | null) => {
    if (!dateString) return '-';
    try {
      const diffMs = Math.max(0, Date.now() - new Date(dateString).getTime());
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMinutes / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffMinutes < 60) return `${diffMinutes}m`;
      if (diffHours < 24) return `${diffHours}h`;
      return `${diffDays}d ${diffHours % 24}h`;
    } catch {
      return '-';
    }
  };

  const isDelayWarning = (dateString?: string | null) => {
    if (!dateString) return false;
    try {
      const diffMs = Date.now() - new Date(dateString).getTime();
      return diffMs / (1000 * 60 * 60) >= 24;
    } catch {
      return false;
    }
  };

  const embarqueOrders = orders.filter((o) => o.status === ORDER_STATUS.AGUARDANDO_EMBARQUE);
  const separacaoOrders = orders.filter((o) => o.status === ORDER_STATUS.AGUARDANDO_SEPARACAO);
  const notaFiscalOrders = orders.filter((o) => o.status === ORDER_STATUS.AGUARDANDO_NOTA_FISCAL);
  const urgentesCount = orders.filter((o) => o.isUrgent).length;

  const renderOrderCard = (order: OrderItem, stageRefDate: string | null | undefined) => {
    const delay = isDelayWarning(stageRefDate);
    const elapsed = getElapsed(stageRefDate);

    return (
      <div
        key={order.id}
        className={`p-4 rounded-2xl border transition-all duration-300 relative overflow-hidden shadow-sm ${
          order.isUrgent
            ? 'bg-rose-50/95 dark:bg-rose-950/60 border-rose-400 dark:border-rose-700/80 ring-2 ring-rose-500/40'
            : delay
              ? 'bg-amber-50/70 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700/80'
              : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-1.5">
            <span className="font-mono text-base font-extrabold text-[#163765] dark:text-cyan-400">
              #{order.orderNumber}
            </span>
            {order.orderType && (
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {order.orderType}
              </span>
            )}
          </div>

          <div className="flex items-center space-x-1">
            {order.isUrgent && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-rose-600 text-white shadow-xs animate-pulse">
                Urgente
              </span>
            )}
            <span
              title="Tempo na etapa atual"
              className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center space-x-1 ${
                delay
                  ? 'bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 border-amber-300'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
              }`}
            >
              <Clock className="h-2.5 w-2.5" />
              <span>{elapsed}</span>
            </span>
          </div>
        </div>

        <div className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 leading-snug">
          {order.customerName}
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <div className="truncate max-w-[65%]">
            <span>{order.createdBy?.name || 'Sistema'}</span>
            {order.createdBy?.department?.name && (
              <span className="text-slate-400 dark:text-slate-500">
                {' '}
                ({order.createdBy.department.name})
              </span>
            )}
          </div>

          {order.romaneio ? (
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
              Rom: {order.romaneio}
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">
              {format(new Date(order.createdAt), 'dd/MM HH:mm')}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col p-3 sm:p-5 transition-colors">
      <header className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-3xl p-4 shadow-sm mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <Link
            href="/"
            className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition flex items-center space-x-1.5 text-xs font-semibold"
            title="Voltar ao Painel Geral"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Voltar ao Painel</span>
          </Link>

          <div className="flex items-center space-x-2.5 pl-2 border-l border-slate-200 dark:border-slate-800">
            <div className="h-9 w-9 rounded-2xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-200 dark:border-purple-800">
              <Tv className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Painel Kiosk &bull; Modo TV
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  Ao Vivo
                </span>
              </div>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Visualização em tempo real para telas operacionais da Logística, Almoxarifado e Faturamento
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 sm:space-x-3">
          {urgentesCount > 0 && (
            <div className="px-3 py-1.5 rounded-2xl bg-rose-600 text-white text-xs font-black flex items-center space-x-1.5 shadow-md shadow-rose-900/20">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>
                {urgentesCount} URGENTE{urgentesCount > 1 ? 'S' : ''}
              </span>
            </div>
          )}

          <div className="px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-center">
            <div className="font-mono text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-tight">
              {format(currentTime, 'HH:mm:ss')}
            </div>
            <div className="text-[10px] text-slate-400 dark:text-slate-500 capitalize">
              {format(currentTime, "EEEE, dd 'de' MMMM", { locale: ptBR })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              fetchKioskOrders();
              setCountdown(15);
            }}
            title="Atualizar agora"
            className="p-2 sm:px-3 sm:py-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center space-x-1.5 transition"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${countdown <= 2 ? 'animate-spin text-[#00a8cc]' : ''}`} />
            <span className="hidden sm:inline">{countdown}s</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Sair da tela cheia' : 'Entrar em tela cheia'}
            className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 space-y-3">
          <div className="h-9 w-9 border-3 border-[#00a8cc] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-medium">Carregando esteira em tempo real...</p>
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 md:grid-cols-3 gap-4 overflow-hidden">
          <div className="flex flex-col bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 bg-amber-500/10 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/60 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-amber-500 text-white shadow-xs">
                  <Truck className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-amber-900 dark:text-amber-200">
                    1. Aguardando Embarque
                  </h2>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">Responsável: Logística</p>
                </div>
              </div>
              <span className="font-mono text-lg font-black text-amber-800 dark:text-amber-200 px-3 py-1 rounded-xl bg-amber-100 dark:bg-amber-900/50 border border-amber-300 dark:border-amber-700">
                {embarqueOrders.length}
              </span>
            </div>

            <div className="p-3 flex-1 overflow-y-auto space-y-3">
              {embarqueOrders.length === 0 ? (
                <div className="p-10 text-center text-slate-400 dark:text-slate-500 text-xs">
                  Nenhum pedido aguardando embarque no momento.
                </div>
              ) : (
                embarqueOrders.map((o) => renderOrderCard(o, o.createdAt))
              )}
            </div>
          </div>

          <div className="flex flex-col bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 bg-blue-500/10 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-900/60 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
                  <CheckCircle2 className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-blue-900 dark:text-blue-200">
                    2. Aguardando Separação
                  </h2>
                  <p className="text-[11px] text-blue-700 dark:text-blue-400">Responsável: Almoxarifado</p>
                </div>
              </div>
              <span className="font-mono text-lg font-black text-blue-800 dark:text-blue-200 px-3 py-1 rounded-xl bg-blue-100 dark:bg-blue-900/50 border border-blue-300 dark:border-blue-700">
                {separacaoOrders.length}
              </span>
            </div>

            <div className="p-3 flex-1 overflow-y-auto space-y-3">
              {separacaoOrders.length === 0 ? (
                <div className="p-10 text-center text-slate-400 dark:text-slate-500 text-xs">
                  Nenhum pedido aguardando separação no momento.
                </div>
              ) : (
                separacaoOrders.map((o) => renderOrderCard(o, o.embarqueDate || o.createdAt))
              )}
            </div>
          </div>

          <div className="flex flex-col bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/90 dark:border-slate-800 rounded-3xl overflow-hidden shadow-xs">
            <div className="p-4 bg-purple-500/10 dark:bg-purple-950/30 border-b border-purple-200 dark:border-purple-900/60 flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2">
                <div className="p-2 rounded-xl bg-purple-600 text-white shadow-xs">
                  <FileText className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-purple-900 dark:text-purple-200">
                    3. Aguardando Nota Fiscal
                  </h2>
                  <p className="text-[11px] text-purple-700 dark:text-purple-400">Responsável: Faturamento</p>
                </div>
              </div>
              <span className="font-mono text-lg font-black text-purple-800 dark:text-purple-200 px-3 py-1 rounded-xl bg-purple-100 dark:bg-purple-900/50 border border-purple-300 dark:border-purple-700">
                {notaFiscalOrders.length}
              </span>
            </div>

            <div className="p-3 flex-1 overflow-y-auto space-y-3">
              {notaFiscalOrders.length === 0 ? (
                <div className="p-10 text-center text-slate-400 dark:text-slate-500 text-xs">
                  Nenhum pedido aguardando emissão de NF no momento.
                </div>
              ) : (
                notaFiscalOrders.map((o) =>
                  renderOrderCard(o, o.separationDate || o.embarqueDate || o.createdAt)
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
