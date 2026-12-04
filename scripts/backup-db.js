/**
 * Script de Backup Consistente do Banco SQLite (compatível com WAL Mode)
 * Uso: node scripts/backup-db.js
 */

const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const DB_PATH = path.resolve(__dirname, '..', 'prisma', 'dev.db');
const BACKUP_DIR = path.resolve(__dirname, '..', 'backups');
const MAX_BACKUPS = 30;

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function formatDate(d) {
  const pad = (n) => String(n).padStart(2, '0');
  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const mins = pad(d.getMinutes());
  const secs = pad(d.getSeconds());
  return `${year}-${month}-${day}_${hours}-${mins}-${secs}`;
}

async function backup() {
  console.log('--- Iniciando Rotina de Backup Consistente do Banco SQLite ---');

  if (!fs.existsSync(DB_PATH)) {
    console.error(`[ERRO] Arquivo de banco de dados não encontrado em: ${DB_PATH}`);
    process.exit(1);
  }

  ensureDir(BACKUP_DIR);

  const timestamp = formatDate(new Date());
  const backupFileName = `backup-dev-${timestamp}.db`;
  const destinationPath = path.join(BACKUP_DIR, backupFileName);
  const escapedDest = destinationPath.replace(/\\/g, '/').replace(/'/g, "''");

  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: `file:${DB_PATH.replace(/\\/g, '/')}`,
      },
    },
  });

  try {
    // VACUUM INTO cria snapshot consistente mesmo com WAL mode ativo e gravações concorrentes
    await prisma.$executeRawUnsafe(`VACUUM INTO '${escapedDest}'`);
    console.log('[OK] Snapshot consistente gerado via VACUUM INTO.');
  } catch (vacuumErr) {
    console.warn('[AVISO] VACUUM INTO indisponível, executando checkpoint WAL antes da cópia:', vacuumErr.message);
    try {
      await prisma.$queryRawUnsafe('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch (ckptErr) {
      console.warn('[AVISO] Não foi possível executar checkpoint WAL:', ckptErr.message);
    }
    fs.copyFileSync(DB_PATH, destinationPath);
  } finally {
    await prisma.$disconnect();
  }

  const stats = fs.statSync(destinationPath);
  const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);

  console.log(`[OK] Backup criado com sucesso: ${backupFileName} (${sizeMb} MB)`);
  console.log(`[OK] Localização: ${destinationPath}`);

  const allBackups = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.startsWith('backup-dev-') && f.endsWith('.db'))
    .map((f) => ({
      name: f,
      time: fs.statSync(path.join(BACKUP_DIR, f)).mtime.getTime(),
    }))
    .sort((a, b) => b.time - a.time);

  if (allBackups.length > MAX_BACKUPS) {
    const toRemove = allBackups.slice(MAX_BACKUPS);
    console.log(`[INFO] Removendo ${toRemove.length} backup(s) antigo(s)...`);
    for (const b of toRemove) {
      fs.unlinkSync(path.join(BACKUP_DIR, b.name));
      console.log(`  - Removido: ${b.name}`);
    }
  }

  console.log(`[CONCLUÍDO] Total de backups mantidos: ${Math.min(allBackups.length, MAX_BACKUPS)}`);
}

backup().catch((err) => {
  console.error('[FALHA NO BACKUP]:', err);
  process.exit(1);
});
