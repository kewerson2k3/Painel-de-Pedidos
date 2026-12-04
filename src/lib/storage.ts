import path from 'path';
import { existsSync } from 'fs';

export const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.pdf',
  '.xml',
  '.xlsx',
  '.xls',
  '.csv',
  '.docx',
  '.doc',
  '.png',
  '.jpg',
  '.jpeg',
  '.txt',
]);

export const MAX_UPLOAD_FILE_SIZE = 30 * 1024 * 1024; // 30 MB

export function getUploadDir(): string {
  const customDir = process.env.UPLOAD_DIR?.trim();
  if (customDir) {
    return path.resolve(customDir);
  }
  return path.resolve(process.cwd(), 'storage', 'uploads');
}

export function getLegacyUploadDir(): string {
  return path.resolve(process.cwd(), 'public', 'uploads');
}

export function isValidStoredFilename(filename: string): boolean {
  if (!filename || typeof filename !== 'string') return false;
  if (filename !== path.basename(filename)) return false;
  if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) return false;
  return /^[a-zA-Z0-9._-]+$/.test(filename);
}

/**
 * Resolve o caminho físico de um arquivo armazenado com segurança,
 * procurando no diretório principal (storage/uploads) e fallback em public/uploads.
 */
export function resolveStoredFilePath(filename: string): string | null {
  if (!isValidStoredFilename(filename)) return null;

  const primaryDir = getUploadDir();
  const primaryPath = path.resolve(primaryDir, filename);
  if (primaryPath.startsWith(primaryDir + path.sep) && existsSync(primaryPath)) {
    return primaryPath;
  }

  const legacyDir = getLegacyUploadDir();
  const legacyPath = path.resolve(legacyDir, filename);
  if (legacyPath.startsWith(legacyDir + path.sep) && existsSync(legacyPath)) {
    return legacyPath;
  }

  return null;
}

function hasExecutableMagicBytes(buffer: Buffer): boolean {
  if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
    // MZ (Windows PE/EXE/DLL)
    return true;
  }
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x7f &&
    buffer[1] === 0x45 &&
    buffer[2] === 0x4c &&
    buffer[3] === 0x46
  ) {
    // ELF
    return true;
  }
  if (buffer.length >= 2 && buffer[0] === 0x23 && buffer[1] === 0x21) {
    // #! script shebang
    return true;
  }
  return false;
}

/**
 * Valida extensão e assinatura básica de conteúdo (magic bytes) para impedir upload de arquivos disfarçados.
 */
export function validateUploadedFileContent(
  ext: string,
  buffer: Buffer
): { valid: boolean; error?: string } {
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: `Extensão '${ext}' não permitida. Apenas PDF, XML, Planilhas (XLSX, XLS, CSV), Documentos e Imagens são aceitos.`,
    };
  }

  if (buffer.length === 0) {
    return { valid: false, error: 'O arquivo enviado está vazio.' };
  }

  if (hasExecutableMagicBytes(buffer)) {
    return { valid: false, error: 'Arquivo executável ou script não permitido.' };
  }

  switch (ext) {
    case '.pdf': {
      const header = buffer.subarray(0, 5).toString('ascii');
      if (!header.startsWith('%PDF-')) {
        return { valid: false, error: 'O arquivo não possui cabeçalho PDF válido.' };
      }
      return { valid: true };
    }
    case '.png': {
      const isPng =
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47;
      if (!isPng) {
        return { valid: false, error: 'O arquivo não possui assinatura PNG válida.' };
      }
      return { valid: true };
    }
    case '.jpg':
    case '.jpeg': {
      const isJpg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
      if (!isJpg) {
        return { valid: false, error: 'O arquivo não possui assinatura JPEG válida.' };
      }
      return { valid: true };
    }
    case '.xlsx':
    case '.docx': {
      const isZip =
        buffer.length >= 4 &&
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        (buffer[2] === 0x03 || buffer[2] === 0x05);
      if (!isZip) {
        return { valid: false, error: `O arquivo ${ext.toUpperCase()} não possui formato válido.` };
      }
      return { valid: true };
    }
    case '.xml': {
      const sample = buffer.subarray(0, 2048).toString('utf8').replace(/^\uFEFF/, '').trimStart();
      if (!sample.startsWith('<')) {
        return { valid: false, error: 'O arquivo XML não possui estrutura XML válida.' };
      }
      return { valid: true };
    }
    case '.csv':
    case '.txt': {
      if (buffer.subarray(0, 4096).includes(0x00)) {
        return { valid: false, error: 'O arquivo de texto contém conteúdo binário inválido.' };
      }
      return { valid: true };
    }
    default:
      return { valid: true };
  }
}

export function getContentTypeForExtension(ext: string): {
  mimeType: string;
  inlineAllowed: boolean;
} {
  switch (ext.toLowerCase()) {
    case '.pdf':
      return { mimeType: 'application/pdf', inlineAllowed: true };
    case '.png':
      return { mimeType: 'image/png', inlineAllowed: true };
    case '.jpg':
    case '.jpeg':
      return { mimeType: 'image/jpeg', inlineAllowed: true };
    case '.xml':
      return { mimeType: 'application/xml; charset=utf-8', inlineAllowed: true };
    case '.txt':
      return { mimeType: 'text/plain; charset=utf-8', inlineAllowed: true };
    case '.csv':
      return { mimeType: 'text/csv; charset=utf-8', inlineAllowed: false };
    case '.xlsx':
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        inlineAllowed: false,
      };
    case '.xls':
      return { mimeType: 'application/vnd.ms-excel', inlineAllowed: false };
    case '.docx':
      return {
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        inlineAllowed: false,
      };
    case '.doc':
      return { mimeType: 'application/msword', inlineAllowed: false };
    default:
      return { mimeType: 'application/octet-stream', inlineAllowed: false };
  }
}

/**
 * Extrai o nome de arquivo salvo de uma URL interna (/api/files/... ou /uploads/...).
 */
export function extractStoredFilenameFromUrl(url?: string | null): string | null {
  if (!url) return null;
  const cleanUrl = url.split('?')[0].trim();
  const match = cleanUrl.match(/^\/(?:api\/files|uploads)\/([a-zA-Z0-9._-]+)$/);
  return match ? match[1] : null;
}
