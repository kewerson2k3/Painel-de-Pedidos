import { ORDER_TYPES } from '@/lib/constants';

export function parseDateStartLocal(dateStr: string): Date | null {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 0, 0, 0, 0);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseDateEndLocal(dateStr: string): Date | null {
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day, 23, 59, 59, 999);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseOptionalOrderValue(raw: unknown): {
  valid: boolean;
  value: number | null;
  error?: string;
} {
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return { valid: true, value: null };
  }

  let normalized = String(raw).trim().replace(/^R\$\s*/i, '');
  if (normalized.includes(',') && normalized.includes('.')) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else {
    normalized = normalized.replace(',', '.');
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return { valid: false, value: null, error: 'Valor do pedido inválido.' };
  }

  return { valid: true, value: Math.round(parsed * 100) / 100 };
}

export function normalizeOrderType(raw?: unknown): string {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (!str) return 'Venda';

  const matched = ORDER_TYPES.find((t) => t.toLowerCase() === str.toLowerCase());
  if (matched) return matched;
  if (str.toLowerCase() === 'servico') return 'Serviço';
  return str;
}

export function isValidOrderType(raw?: unknown): boolean {
  if (raw === undefined || raw === null || String(raw).trim() === '') return true;
  const normalized = normalizeOrderType(raw);
  return (ORDER_TYPES as readonly string[]).includes(normalized);
}

export function normalizeNullableText(raw: unknown, maxLength = 2000): string | null {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,50}$/.test(username);
}

export function isValidNfeAccessKey(key: string): boolean {
  return /^\d{44}$/.test(key);
}

export interface AttachmentRef {
  url: string;
  name: string;
  size?: number;
}

export function sanitizeAttachmentArray(raw: unknown): AttachmentRef[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed;
    } catch {
      return [];
    }
  }

  const clean: AttachmentRef[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Record<string, unknown>;
    const url = typeof candidate.url === 'string' ? candidate.url.trim() : '';
    const name = typeof candidate.name === 'string' ? candidate.name.trim() : '';
    if (!url || !name) continue;
    if (!url.startsWith('/api/files/') && !url.startsWith('/uploads/')) continue;

    clean.push({
      url,
      name: name.slice(0, 200),
      size: typeof candidate.size === 'number' && Number.isFinite(candidate.size) ? candidate.size : undefined,
    });
  }

  return clean;
}

/**
 * Escapa valores CSV prevenindo Formula Injection (Excel) quando iniciado com =, +, -, @, tab ou CR.
 */
export function escapeCsvCell(val: unknown): string {
  if (val === null || val === undefined) return '';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}
