'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Edit2, AlertCircle, Save } from 'lucide-react';
import { OrderItem, UserSession } from '@/types';
import { ORDER_TYPES } from '@/lib/constants';
import {
  canViewDeliveryNotes,
  canViewFiscalNotes,
  canViewSeparationNotes,
  isServiceOrderType,
} from '@/lib/permissions';

interface EditOrderModalProps {
  isOpen: boolean;
  order: OrderItem | null;
  currentUser: UserSession | null;
  onClose: () => void;
  onSuccess: () => void;
}

export default function EditOrderModal({
  isOpen,
  order,
  currentUser,
  onClose,
  onSuccess,
}: EditOrderModalProps) {
  const [mounted, setMounted] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerCode, setCustomerCode] = useState('');
  const [orderType, setOrderType] = useState('Venda');
  const [orderValue, setOrderValue] = useState('');
  const [isUrgent, setIsUrgent] = useState(false);
  const [separationNotes, setSeparationNotes] = useState('');
  const [fiscalNotes, setFiscalNotes] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [generalNotes, setGeneralNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (order && isOpen) {
      setCustomerName(order.customerName || '');
      setCustomerCode(order.customerCode || '');
      setOrderType(order.orderType || 'Venda');
      setOrderValue(
        order.orderValue !== null && order.orderValue !== undefined
          ? String(order.orderValue).replace('.', ',')
          : ''
      );
      setIsUrgent(Boolean(order.isUrgent));
      setSeparationNotes(order.separationNotes || '');
      setFiscalNotes(order.fiscalNotes || '');
      setDeliveryNotes(order.deliveryNotes || '');
      setGeneralNotes(order.generalNotes || '');
      setError('');
    }
  }, [order, isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !loading) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!mounted || !isOpen || !order) return null;

  const isService = isServiceOrderType(orderType);
  const allowSeparation = canViewSeparationNotes(currentUser, order);
  const allowFiscal = canViewFiscalNotes(currentUser, order);
  const allowDelivery = canViewDeliveryNotes(currentUser, order);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!customerName.trim()) {
      setError('O nome do cliente é obrigatório.');
      return;
    }

    setLoading(true);

    try {
      const payload: Record<string, unknown> = {
        customerName: customerName.trim(),
        customerCode: customerCode.trim() || null,
        orderType,
        orderValue: orderValue.trim() || null,
        isUrgent,
        generalNotes: generalNotes.trim() || null,
      };

      if (allowSeparation) {
        payload.separationNotes = isService ? null : separationNotes.trim() || null;
      }
      if (allowFiscal) {
        payload.fiscalNotes = fiscalNotes.trim() || null;
      }
      if (allowDelivery) {
        payload.deliveryNotes = isService ? null : deliveryNotes.trim() || null;
      }

      const res = await fetch(`/api/orders/${order.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'EDITAR', payload }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Erro ao salvar alterações do pedido.');
        return;
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Erro ao comunicar com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onClose();
      }}
      className="fixed inset-0 z-[9999] w-screen h-screen bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-800 w-full max-w-xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="px-6 py-5 bg-white dark:bg-slate-900 text-slate-900 dark:text-white flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="h-9 w-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-100 dark:border-blue-900/60">
              <Edit2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Editar Pedido #{order.orderNumber}
              </h2>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Atualize os dados cadastrais e instruções do pedido
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs rounded-xl flex items-center space-x-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Nome / Razão Social do Cliente <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Código Cliente
              </label>
              <input
                type="text"
                value={customerCode}
                onChange={(e) => setCustomerCode(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tipo do Pedido
              </label>
              <select
                value={orderType}
                onChange={(e) => setOrderType(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
              >
                {ORDER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Valor (R$)
              </label>
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ex: 1500,00"
                value={orderValue}
                onChange={(e) => setOrderValue(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
              />
            </div>
          </div>

          <label className="flex items-center space-x-2.5 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer">
            <input
              type="checkbox"
              checked={isUrgent}
              onChange={(e) => setIsUrgent(e.target.checked)}
              className="h-4 w-4 rounded text-rose-600 focus:ring-rose-500"
            />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Marcar como Pedido Urgente (Prioridade Máxima)
            </span>
          </label>

          {!isService && allowSeparation && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observação de Separação (Logística & Almoxarifado)
              </label>
              <textarea
                rows={2}
                value={separationNotes}
                onChange={(e) => setSeparationNotes(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
              />
            </div>
          )}

          {allowFiscal && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observação Fiscal (Faturamento)
              </label>
              <textarea
                rows={2}
                value={fiscalNotes}
                onChange={(e) => setFiscalNotes(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
              />
            </div>
          )}

          {!isService && allowDelivery && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Observação de Entrega (Transporte)
              </label>
              <textarea
                rows={2}
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Observações Gerais
            </label>
            <textarea
              rows={2}
              value={generalNotes}
              onChange={(e) => setGeneralNotes(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#00a8cc] transition"
            />
          </div>

          <div className="pt-2 flex justify-end space-x-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold text-xs rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 bg-gradient-to-r from-[#163765] to-[#00a8cc] hover:from-[#112c52] hover:to-[#0092b3] text-white font-semibold text-xs rounded-xl shadow-md transition flex items-center space-x-1.5 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{loading ? 'Salvando...' : 'Salvar Alterações'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
