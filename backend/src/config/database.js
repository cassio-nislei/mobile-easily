import fb from 'node-firebird';
import Database from 'better-sqlite3';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { env } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Configuração do pool de conexões Firebird
 */
export const firebirdConfig = {
  host: env.firebird.host,
  port: env.firebird.port,
  database: env.firebird.database,
  user: env.firebird.user,
  password: env.firebird.password,
  charset: env.firebird.charset,
  role: env.firebird.role,
  pageSize: 4096,
  // Pool settings
  max: env.firebird.maxPool,
  min: env.firebird.minPool,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
};

/**
 * Configuração do SQLite
 */
export const sqliteConfig = {
  path: resolve(__dirname, '../../', env.sqlite.path),
  // Opções do better-sqlite3
  options: {
    verbose: env.nodeEnv === 'development' ? console.log : null,
    fileMustExist: false,
    timeout: env.sync.timeoutMs,
  },
};

/**
 * Nomes das tabelas (iguais em Firebird e SQLite)
 */
export const tableNames = {
  pedido: 'c000056',
  pedidoItem: 'c000057',
  cliente: 'c000007',
  produto: 'c000025',
  embarque: 'embarque',
  embarqueCx: 'embarquecx',
  syncAudit: 'sync_audit',
  mobileSyncEvent: 'mobile_sync_events',
  estoque: 'c000100',
  sequencia: 'c000000',
  desossa: 'desossa',
  miudos: 'miudos',
  // Firebird table names (uppercase)
  DESOSSA: 'DESOSSA',
  MIUDOS: 'MIUDOS',
};

/**
 * Campos de sincronismo por tabela
 */
export const syncFields = {
  // Tabelas de download (server -> local)
  download: {
    pedido: {
      localRecField: 'DT_SINC_REC',      // Preenchido no SQLite local ao receber
      serverEnvField: 'DT_SINC_ENV',     // Preenchido no Firebird ao enviar
      serverStatusField: 'STATUS',       // '0' = pendente (baixa p/ app), '1' = enviado pelo app
      serverAutorizadoField: 'AUTORIZADO', // '1' = autorizado (pré-requisito de download)
    },
    pedidoItem: {
      // Herda sincronismo do pedido (c000056)
    },
    cliente: {},
    produto: {},
    embarque: {
      localRecField: 'dt_sinc_rec',      // Preenchido no SQLite local ao receber
      serverEnvField: 'DT_SINC_REC',     // Preenchido no Firebird ao enviar
      tipoField: 'tipo',                 // 'S' = processa estoque, 'N' = ignora
    },
    embarqueCx: {
      localRecField: 'dt_sinc_rec',      // Preenchido no SQLite local ao receber
      serverEnvField: 'DT_SINC_REC',     // Preenchido no Firebird ao enviar
      tipoField: 'tipo',                 // 'S' = processa estoque, 'N' = ignora
    },
    desossa: {
      localRecField: 'dt_sinc_rec',      // Preenchido no SQLite local ao receber
      serverEnvField: 'DT_SINC_REC',     // Preenchido no Firebird ao enviar
      tipoField: 'TIPO',                 // 'S' = processa estoque, 'N' = ignora (Firebird usa maiúsculo)
    },
    miudos: {
      localRecField: 'dt_sinc_rec',      // Preenchido no SQLite local ao receber
      serverEnvField: 'DT_SINC_REC',     // Preenchido no Firebird ao enviar
      tipoField: 'TIPO',                 // 'S' = processa estoque, 'N' = ignora (Firebird usa maiúsculo)
    },
  },
  // Tabelas de upload (local -> server)
  upload: {
    embarque: {
      localStatusField: 'status',        // 'N' = Novo, 'S' = Sincronizado
      serverRecField: 'DT_SINC_REC',     // Preenchido no Firebird ao receber
    },
    embarqueCx: {
      localStatusField: 'status',        // 'N' = Novo, 'S' = Sincronizado
      serverRecField: 'DT_SINC_REC',     // Preenchido no Firebird ao receber
    },
    desossa: {
      localStatusField: 'STATUS',        // 'N' = Novo, 'S' = Sincronizado (maiúsculo no SQLite)
      serverRecField: 'DT_SINC_REC',     // Preenchido no Firebird ao receber
    },
    miudos: {
      localStatusField: 'STATUS',        // 'N' = Novo, 'S' = Sincronizado (maiúsculo no SQLite)
      serverRecField: 'DT_SINC_REC',     // Preenchido no Firebird ao receber
    },
  },
};

export default {
  firebird: firebirdConfig,
  sqlite: sqliteConfig,
  tables: tableNames,
  syncFields,
};