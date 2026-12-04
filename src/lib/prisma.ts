import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';

const globalForPrisma = global as unknown as {
  prisma: PrismaClient;
  prismaPragmaPromise?: Promise<void>;
};

function getDatabaseUrl(): string {
  const envUrl = process.env.DATABASE_URL;

  if (
    envUrl &&
    (envUrl.startsWith('postgresql:') ||
      envUrl.startsWith('postgres:') ||
      envUrl.startsWith('mysql:'))
  ) {
    return envUrl;
  }

  if (
    envUrl &&
    (envUrl.startsWith('file:///') ||
      /file:[a-zA-Z]:/.test(envUrl) ||
      envUrl.startsWith('file:/'))
  ) {
    return envUrl;
  }

  const defaultDbPath = path.resolve(process.cwd(), 'prisma', 'dev.db');
  if (fs.existsSync(defaultDbPath)) {
    return `file:${defaultDbPath.replace(/\\/g, '/')}`;
  }

  return `file:${defaultDbPath.replace(/\\/g, '/')}`;
}

const resolvedDbUrl = getDatabaseUrl();
process.env.DATABASE_URL = resolvedDbUrl;

export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient({
    datasources: {
      db: {
        url: resolvedDbUrl,
      },
    },
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

export function ensureSqlitePragmas(): Promise<void> {
  if (!resolvedDbUrl.startsWith('file:')) {
    return Promise.resolve();
  }

  if (!globalForPrisma.prismaPragmaPromise) {
    globalForPrisma.prismaPragmaPromise = Promise.all([
      prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;'),
      prisma.$queryRawUnsafe('PRAGMA synchronous = NORMAL;'),
      prisma.$queryRawUnsafe('PRAGMA busy_timeout = 10000;'),
      prisma.$queryRawUnsafe('PRAGMA temp_store = MEMORY;'),
      prisma.$queryRawUnsafe('PRAGMA cache_size = -64000;'),
    ])
      .then(() => undefined)
      .catch((err) => {
        if (process.env.NODE_ENV === 'development') {
          console.warn('Configuração de pragmas SQLite:', err?.message || err);
        }
      });
  }

  return globalForPrisma.prismaPragmaPromise;
}

void ensureSqlitePragmas();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
