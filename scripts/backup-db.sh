#!/usr/bin/env bash
# Script de Backup Diário do Banco de Dados SQLite para VPS
# Adicionar no crontab da VPS com: crontab -e
# Exemplo: 0 3 * * * /bin/bash /caminho/do/projeto/scripts/backup-db.sh >> /var/log/painel-backup.log 2>&1

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "=========================================================="
echo "Iniciando Backup do Painel de Pedidos em: $(date)"
echo "Projeto em: $PROJECT_ROOT"

cd "$PROJECT_ROOT"
node scripts/backup-db.js

echo "Backup finalizado em: $(date)"
echo "=========================================================="
