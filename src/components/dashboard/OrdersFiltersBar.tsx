'use client';

import React from 'react';
import { AlertTriangle, ChevronDown, Filter, Flame, RotateCcw, Search, User, X } from 'lucide-react';
import { ORDER_STATUS, ORDER_TYPES } from '@/lib/constants';
import { UserSession } from '@/types';

export interface SimpleUser {
  id: string;
  name: string;
  username: string;
  department?: {
    id: string;
    name: string;
    code: string;
  };
}

interface OrdersFiltersBarProps {
  currentUser: UserSession | null;
  users: SimpleUser[];
  selectedTab: string;
  onSelectTab: (tab: string) => void;
  selectedUserId: string;
  onChangeUserId: (id: string) => void;
  orderTypeFilter: string;
  onChangeOrderType: (type: string) => void;
  urgentOnly: boolean;
  onToggleUrgentOnly: () => void;
  searchInput: string;
  onChangeSearchInput: (value: string) => void;
  hidePreFiscalStages: boolean;
  hasActiveFilters: boolean;
  onClearAllFilters: () => void;
  counts: {
    aguardandoEmbarque: number;
    aguardandoSeparacao: number;
    aguardandoNotaFiscal: number;
    faturados: number;
    pendentesAjuste: number;
  };
}

export default function OrdersFiltersBar({
  currentUser,
  users,
  selectedTab,
  onSelectTab,
  selectedUserId,
  onChangeUserId,
  orderTypeFilter,
  onChangeOrderType,
  urgentOnly,
  onToggleUrgentOnly,
  searchInput,
  onChangeSearchInput,
  hidePreFiscalStages,
  hasActiveFilters,
  onClearAllFilters,
  counts,
}: OrdersFiltersBarProps) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-3 sm:p-4 border border-slate-200/80 dark:border-slate-800 shadow-xs">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center space-x-1 overflow-x-auto p-1 bg-slate-100/80 dark:bg-slate-800 rounded-2xl scrollbar-none">
          <button
            type="button"
            onClick={() => onSelectTab('queue')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center space-x-1.5 ${
              selectedTab === 'queue'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Minha Fila</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('ALL')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
              selectedTab === 'ALL'
                ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Todos os Pedidos</span>
          </button>

          {!hidePreFiscalStages && (
            <button
              type="button"
              onClick={() => onSelectTab(ORDER_STATUS.AGUARDANDO_EMBARQUE)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center space-x-1.5 ${
                selectedTab === ORDER_STATUS.AGUARDANDO_EMBARQUE
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Embarque</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 font-bold">
                {counts.aguardandoEmbarque}
              </span>
            </button>
          )}

          {!hidePreFiscalStages && (
            <button
              type="button"
              onClick={() => onSelectTab(ORDER_STATUS.AGUARDANDO_SEPARACAO)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center space-x-1.5 ${
                selectedTab === ORDER_STATUS.AGUARDANDO_SEPARACAO
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <span>Separação</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 font-bold">
                {counts.aguardandoSeparacao}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectTab(ORDER_STATUS.AGUARDANDO_NOTA_FISCAL)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center space-x-1.5 ${
              selectedTab === ORDER_STATUS.AGUARDANDO_NOTA_FISCAL
                ? 'bg-purple-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Nota Fiscal</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 font-bold">
              {counts.aguardandoNotaFiscal}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab(ORDER_STATUS.FATURADO)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center space-x-1.5 ${
              selectedTab === ORDER_STATUS.FATURADO
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <span>Faturados</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 font-bold">
              {counts.faturados}
            </span>
          </button>

          {!hidePreFiscalStages && (
            <button
              type="button"
              onClick={() => onSelectTab(ORDER_STATUS.PENDENTE_AJUSTE)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap flex items-center space-x-1.5 ${
                selectedTab === ORDER_STATUS.PENDENTE_AJUSTE
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-rose-600 dark:text-rose-400 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Pendentes de Ajuste</span>
              {counts.pendentesAjuste > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-rose-700 text-white font-bold">
                  {counts.pendentesAjuste}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative min-w-[220px]">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
              <User className="h-4 w-4" />
            </div>
            <select
              aria-label="Filtrar por usuário"
              value={selectedUserId}
              onChange={(e) => onChangeUserId(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition appearance-none cursor-pointer"
            >
              <option value="">
                {currentUser?.role === 'ADMIN' ||
                currentUser?.departmentCode === 'TI' ||
                currentUser?.departmentCode === 'GERENCIA_SUPERVISAO'
                  ? 'Todos os Usuários (Visão Geral)'
                  : currentUser?.departmentCode === 'LOGISTICA' ||
                      currentUser?.departmentCode === 'ALMOXARIFADO' ||
                      currentUser?.departmentCode === 'TRANSPORTE'
                    ? 'Todos (Logística, Almox. & Transporte)'
                    : `Todos do Departamento (${currentUser?.departmentName || 'Setor'})`}
              </option>
              {users.map((u) => {
                const isMe = u.id === currentUser?.id;
                const showDept =
                  currentUser?.role === 'ADMIN' ||
                  currentUser?.departmentCode === 'TI' ||
                  currentUser?.departmentCode === 'GERENCIA_SUPERVISAO' ||
                  currentUser?.departmentCode === 'LOGISTICA' ||
                  currentUser?.departmentCode === 'ALMOXARIFADO' ||
                  currentUser?.departmentCode === 'TRANSPORTE';
                return (
                  <option key={u.id} value={u.id}>
                    {u.name}
                    {isMe ? ' (Você)' : ''}
                    {showDept && u.department?.name ? ` - ${u.department.name}` : ''}
                  </option>
                );
              })}
            </select>
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
              <ChevronDown className="h-3.5 w-3.5" />
            </div>
          </div>

          <div className="relative min-w-[140px]">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <Filter className="h-3.5 w-3.5" />
            </div>
            <select
              aria-label="Filtrar por tipo de pedido"
              value={orderTypeFilter}
              onChange={(e) => onChangeOrderType(e.target.value)}
              className="w-full pl-8 pr-8 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition appearance-none cursor-pointer"
            >
              <option value="">Todos os Tipos</option>
              {ORDER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
              <ChevronDown className="h-3.5 w-3.5" />
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleUrgentOnly}
            title={urgentOnly ? 'Mostrar todos os pedidos' : 'Filtrar apenas pedidos urgentes'}
            className={`px-3 py-2 rounded-2xl border text-xs font-semibold shadow-xs transition flex items-center space-x-1.5 shrink-0 ${
              urgentOnly
                ? 'border-rose-400 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 ring-2 ring-rose-400/20'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
            }`}
          >
            <Flame
              className={`h-3.5 w-3.5 ${urgentOnly ? 'text-rose-600 fill-rose-600' : 'text-slate-400'}`}
            />
            <span>Urgentes</span>
          </button>

          <div className="relative w-full sm:w-64 lg:w-72">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
              <Search className="h-4 w-4" />
            </div>
            <input
              type="text"
              value={searchInput}
              onChange={(e) => onChangeSearchInput(e.target.value)}
              placeholder="Buscar Pedido TOTVS, Cliente, Romaneio, NF..."
              className="w-full pl-10 pr-9 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] focus:bg-white dark:focus:bg-slate-800 focus:border-transparent transition"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => onChangeSearchInput('')}
                aria-label="Limpar busca"
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearAllFilters}
              title="Limpar todos os filtros aplicados"
              className="px-3 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold transition flex items-center space-x-1 shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Limpar</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
