'use client';

import React from 'react';
import { Truck, Clock, FileText, CheckCircle2 } from 'lucide-react';
import { ORDER_STATUS } from '@/lib/constants';

interface PipelineCounts {
  aguardandoEmbarque: number;
  aguardandoSeparacao: number;
  aguardandoNotaFiscal: number;
  faturados: number;
}

interface PipelineCardsProps {
  counts: PipelineCounts;
  selectedTab: string;
  hidePreFiscalStages: boolean;
  onSelectTab: (tab: string) => void;
}

export default function PipelineCards({
  counts,
  selectedTab,
  hidePreFiscalStages,
  onSelectTab,
}: PipelineCardsProps) {
  return (
    <div
      className={`grid gap-4 ${
        hidePreFiscalStages
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      }`}
    >
      {!hidePreFiscalStages && (
        <button
          type="button"
          onClick={() => onSelectTab(ORDER_STATUS.AGUARDANDO_EMBARQUE)}
          className={`text-left group relative cursor-pointer p-5 rounded-3xl border transition-all duration-200 bg-white dark:bg-slate-900 overflow-hidden focus:outline-none focus:ring-2 focus:ring-amber-400 ${
            selectedTab === ORDER_STATUS.AGUARDANDO_EMBARQUE
              ? 'border-amber-400 ring-2 ring-amber-400/30 shadow-md'
              : 'border-slate-200/80 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-600/60 hover:shadow-md'
          }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 px-2 py-0.5 rounded-md">
              Etapa 01
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition-transform">
              <Truck className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-4">
            <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {counts.aguardandoEmbarque}
            </div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">
              Aguardando Embarque
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center justify-between">
              <span>Setor: Logística</span>
              <span className="text-amber-600 dark:text-amber-400 font-medium group-hover:translate-x-0.5 transition-transform">
                Filtrar &rarr;
              </span>
            </div>
          </div>
        </button>
      )}

      {!hidePreFiscalStages && (
        <button
          type="button"
          onClick={() => onSelectTab(ORDER_STATUS.AGUARDANDO_SEPARACAO)}
          className={`text-left group relative cursor-pointer p-5 rounded-3xl border transition-all duration-200 bg-white dark:bg-slate-900 overflow-hidden focus:outline-none focus:ring-2 focus:ring-blue-400 ${
            selectedTab === ORDER_STATUS.AGUARDANDO_SEPARACAO
              ? 'border-blue-400 ring-2 ring-blue-400/30 shadow-md'
              : 'border-slate-200/80 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-600/60 hover:shadow-md'
          }`}
        >
          <div className="absolute top-0 left-0 right-0 h-1 bg-blue-500" />
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200/80 dark:border-blue-800/60 px-2 py-0.5 rounded-md">
              Etapa 02
            </span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform">
              <Clock className="h-4 w-4" />
            </div>
          </div>

          <div className="mt-4">
            <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {counts.aguardandoSeparacao}
            </div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">
              Aguardando Separação
            </div>
            <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center justify-between">
              <span>Setor: Almoxarifado</span>
              <span className="text-blue-600 dark:text-blue-400 font-medium group-hover:translate-x-0.5 transition-transform">
                Filtrar &rarr;
              </span>
            </div>
          </div>
        </button>
      )}

      <button
        type="button"
        onClick={() => onSelectTab(ORDER_STATUS.AGUARDANDO_NOTA_FISCAL)}
        className={`text-left group relative cursor-pointer p-5 rounded-3xl border transition-all duration-200 bg-white dark:bg-slate-900 overflow-hidden focus:outline-none focus:ring-2 focus:ring-purple-400 ${
          selectedTab === ORDER_STATUS.AGUARDANDO_NOTA_FISCAL
            ? 'border-purple-400 ring-2 ring-purple-400/30 shadow-md'
            : 'border-slate-200/80 dark:border-slate-800 hover:border-purple-300 dark:hover:border-purple-600/60 hover:shadow-md'
        }`}
      >
        <div className="absolute top-0 left-0 right-0 h-1 bg-purple-500" />
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 border border-purple-200/80 dark:border-purple-800/60 px-2 py-0.5 rounded-md">
            Etapa 03
          </span>
          <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 group-hover:scale-110 transition-transform">
            <FileText className="h-4 w-4" />
          </div>
        </div>

        <div className="mt-4">
          <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {counts.aguardandoNotaFiscal}
          </div>
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">
            Aguardando Nota Fiscal
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center justify-between">
            <span>Setor: Faturamento</span>
            <span className="text-purple-600 dark:text-purple-400 font-medium group-hover:translate-x-0.5 transition-transform">
              Filtrar &rarr;
            </span>
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onSelectTab(ORDER_STATUS.FATURADO)}
        className={`text-left group relative cursor-pointer p-5 rounded-3xl border transition-all duration-200 bg-white dark:bg-slate-900 overflow-hidden focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
          selectedTab === ORDER_STATUS.FATURADO
            ? 'border-emerald-400 ring-2 ring-emerald-400/30 shadow-md'
            : 'border-slate-200/80 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-600/60 hover:shadow-md'
        }`}
      >
        <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500" />
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 px-2 py-0.5 rounded-md">
            Concluído
          </span>
          <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition-transform">
            <CheckCircle2 className="h-4 w-4" />
          </div>
        </div>

        <div className="mt-4">
          <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {counts.faturados}
          </div>
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 mt-1">
            Pedidos Faturados
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 flex items-center justify-between">
            <span>Fluxo finalizado</span>
            <span className="text-emerald-600 dark:text-emerald-400 font-medium group-hover:translate-x-0.5 transition-transform">
              Ver todos &rarr;
            </span>
          </div>
        </div>
      </button>
    </div>
  );
}
