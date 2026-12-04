'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Download, ExternalLink, FileText, FileSpreadsheet } from 'lucide-react';

interface PdfViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  fileUrl: string | null;
  fileName?: string | null;
}

export default function PdfViewerModal({
  isOpen,
  onClose,
  fileUrl,
  fileName,
}: PdfViewerModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  if (!isOpen || !mounted || !fileUrl) return null;

  const cleanTarget = (fileName || fileUrl).split('?')[0].toLowerCase();
  const isImage = /\.(png|jpe?g|webp|gif)$/i.test(cleanTarget);
  const isInlineSupported = isImage || /\.(pdf|xml|txt)$/i.test(cleanTarget);
  const downloadUrl = fileUrl.includes('?') ? `${fileUrl}&download=1` : `${fileUrl}?download=1`;
  const title = fileName || 'Visualização do Documento';

  const modalContent = (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[10000] w-screen h-screen bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-fadeIn"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-5xl h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-100 dark:border-blue-900">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate" title={title}>
                {title}
              </h3>
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                Visualizador Integrado de Documentos
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 shrink-0">
            {isInlineSupported && (
              <a
                href={fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                title="Abrir em nova aba"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            )}
            <a
              href={downloadUrl}
              download={fileName || 'documento'}
              className="p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Baixar arquivo"
            >
              <Download className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Fechar (ESC)"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 w-full bg-slate-100 dark:bg-slate-950 relative overflow-hidden flex items-center justify-center">
          {isImage ? (
            <div className="w-full h-full p-4 overflow-auto flex items-center justify-center">
              <img
                src={fileUrl}
                alt={title}
                className="max-h-full max-w-full object-contain rounded-xl shadow-md"
              />
            </div>
          ) : isInlineSupported ? (
            <iframe
              src={cleanTarget.endsWith('.pdf') ? `${fileUrl}#toolbar=1&navpanes=0` : fileUrl}
              className="w-full h-full border-none bg-white"
              title={title}
            />
          ) : (
            <div className="p-8 max-w-md text-center space-y-4">
              <div className="h-16 w-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center mx-auto">
                <FileSpreadsheet className="h-8 w-8" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  Pré-visualização não suportada pelo navegador
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Arquivos de planilha ou documento Office ({title}) precisam ser baixados para visualização local.
                </p>
              </div>
              <a
                href={downloadUrl}
                download={fileName || 'documento'}
                className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#163765] to-[#00a8cc] text-white text-xs font-semibold shadow-md hover:opacity-95 transition"
              >
                <Download className="h-4 w-4" />
                <span>Baixar {title}</span>
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
