'use client';

import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface AutoRefreshControlProps {
  intervalSeconds?: number;
  pausedByModal?: boolean;
  onRefresh: () => void;
}

export default function AutoRefreshControl({
  intervalSeconds = 20,
  pausedByModal = false,
  onRefresh,
}: AutoRefreshControlProps) {
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [countdown, setCountdown] = useState(intervalSeconds);

  useEffect(() => {
    if (!autoRefresh || pausedByModal) return;

    const timer = setInterval(() => {
      if (document.hidden) return;
      setCountdown((prev) => {
        if (prev <= 1) {
          onRefresh();
          return intervalSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRefresh, pausedByModal, intervalSeconds, onRefresh]);

  return (
    <button
      type="button"
      onClick={() => setAutoRefresh((prev) => !prev)}
      title={
        autoRefresh
          ? `Auto-Refresh ativo (${countdown}s). Clique para pausar.`
          : 'Auto-Refresh pausado. Clique para ativar.'
      }
      className={`px-3 py-2 rounded-2xl border text-xs font-semibold shadow-xs transition-all flex items-center space-x-1.5 shrink-0 ${
        autoRefresh
          ? 'border-cyan-300 dark:border-cyan-800 bg-cyan-50 dark:bg-cyan-950/40 text-[#00a8cc]'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-400'
      }`}
    >
      <Clock
        className={`h-3.5 w-3.5 ${
          autoRefresh && !pausedByModal && countdown <= 2 ? 'animate-spin' : ''
        }`}
      />
      <span>{autoRefresh ? `${countdown}s` : 'Pausado'}</span>
    </button>
  );
}
