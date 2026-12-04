const DEV_FALLBACK_SECRET = 'painel-pedidos-dev-secret-change-in-production';
let warnedMissingSecret = false;

/**
 * Retorna a chave secreta para assinatura e verificação de JWT.
 * Compatível com Edge Runtime e Node.js.
 */
export function getJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) {
    return envSecret;
  }

  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn(
      '[AUTH] JWT_SECRET não definido no ambiente. Defina JWT_SECRET no arquivo .env para garantir segurança das sessões.'
    );
  }

  return DEV_FALLBACK_SECRET;
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(base64 + padding);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T>(base64Url: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(base64Url);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export interface EdgeJwtPayload {
  id: string;
  exp?: number;
  iat?: number;
  [key: string]: unknown;
}

/**
 * Verifica assinatura HMAC-SHA256 e expiração de um JWT usando Web Crypto API (Edge Runtime).
 */
export async function verifyJwtEdge(token: string): Promise<EdgeJwtPayload | null> {
  if (!token || typeof token !== 'string') return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) return null;

  const header = decodeBase64UrlJson<{ alg?: string; typ?: string }>(headerPart);
  if (!header || header.alg !== 'HS256') return null;

  const payload = decodeBase64UrlJson<EdgeJwtPayload>(payloadPart);
  if (!payload || typeof payload.id !== 'string') return null;

  if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
    return null;
  }

  try {
    const encoder = new TextEncoder();
    const secretBytes = encoder.encode(getJwtSecret());
    const key = await crypto.subtle.importKey(
      'raw',
      secretBytes,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signingInput = encoder.encode(`${headerPart}.${payloadPart}`);
    const signatureBytes = base64UrlToUint8Array(signaturePart);

    const valid = await crypto.subtle.verify('HMAC', key, signatureBytes, signingInput);
    return valid ? payload : null;
  } catch {
    return null;
  }
}
