import client from 'prom-client';
import { env } from '../config/env.js';
import pino from 'pino';

const logger = pino({ level: env.log.level });

/**
 * Configuração de Métricas Prometheus
 * Expõe métricas em /metrics para scraping
 */

// Cria registry
const register = new client.Registry();

// Adiciona métricas padrão do Node.js
client.collectDefaultMetrics({ register, prefix: 'pesagem_' });

// ===========================================
// MÉTRICAS CUSTOMIZADAS
// ===========================================

// HTTP Request Duration
export const httpRequestDuration = new client.Histogram({
  name: 'pesagem_http_request_duration_seconds',
  help: 'Duração das requisições HTTP em segundos',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
  registers: [register],
});

// HTTP Request Total
export const httpRequestsTotal = new client.Counter({
  name: 'pesagem_http_requests_total',
  help: 'Total de requisições HTTP',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

// HTTP Request Size
export const httpRequestSize = new client.Histogram({
  name: 'pesagem_http_request_size_bytes',
  help: 'Tamanho das requisições HTTP em bytes',
  labelNames: ['method', 'route'],
  buckets: [100, 1000, 10000, 100000, 1000000],
  registers: [register],
});

// HTTP Response Size
export const httpResponseSize = new client.Histogram({
  name: 'pesagem_http_response_size_bytes',
  help: 'Tamanho das respostas HTTP em bytes',
  labelNames: ['method', 'route'],
  buckets: [100, 1000, 10000, 100000, 1000000],
  registers: [register],
});

// Sync Operations
export const syncOperationsTotal = new client.Counter({
  name: 'pesagem_sync_operations_total',
  help: 'Total de operações de sincronismo',
  labelNames: ['type', 'status'],  // type: download/upload/full, status: success/error
  registers: [register],
});

export const syncDuration = new client.Histogram({
  name: 'pesagem_sync_duration_seconds',
  help: 'Duração das operações de sincronismo em segundos',
  labelNames: ['type'],
  buckets: [1, 5, 10, 30, 60, 120, 300],
  registers: [register],
});

export const syncRecordsProcessed = new client.Histogram({
  name: 'pesagem_sync_records_processed',
  help: 'Quantidade de registros processados por sync',
  labelNames: ['type'],
  buckets: [1, 10, 50, 100, 500, 1000, 5000, 10000],
  registers: [register],
});

// Firebird Connection Pool
export const firebirdConnectionsActive = new client.Gauge({
  name: 'pesagem_firebird_connections_active',
  help: 'Conexões Firebird ativas',
  registers: [register],
});

export const firebirdConnectionsIdle = new client.Gauge({
  name: 'pesagem_firebird_connections_idle',
  help: 'Conexões Firebird ociosas',
  registers: [register],
});

export const firebirdQueryDuration = new client.Histogram({
  name: 'pesagem_firebird_query_duration_seconds',
  help: 'Duração das queries Firebird',
  labelNames: ['operation'],  // select, insert, update
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [register],
});

// SQLite Operations
export const sqliteOperationsTotal = new client.Counter({
  name: 'pesagem_sqlite_operations_total',
  help: 'Total de operações SQLite',
  labelNames: ['operation', 'table'],  // operation: select/insert/update/delete
  registers: [register],
});

export const sqliteQueryDuration = new client.Histogram({
  name: 'pesagem_sqlite_query_duration_seconds',
  help: 'Duração das queries SQLite',
  labelNames: ['operation'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1],
  registers: [register],
});

// Embarque Operations
export const embarqueCreated = new client.Counter({
  name: 'pesagem_embarque_created_total',
  help: 'Total de embarques criados',
  registers: [register],
});

export const caixaCreated = new client.Counter({
  name: 'pesagem_caixa_created_total',
  help: 'Total de caixas criadas',
  registers: [register],
});

export const embarquePendingGauge = new client.Gauge({
  name: 'pesagem_embarque_pending',
  help: 'Embarques pendentes de sincronismo',
  registers: [register],
});

// Desossa/Miudos Operations
export const desossaPendingGauge = new client.Gauge({
  name: 'pesagem_desossa_pending',
  help: 'Desossa pendentes de sincronismo',
  registers: [register],
});

export const miudosPendingGauge = new client.Gauge({
  name: 'pesagem_miudos_pending',
  help: 'Miudos pendentes de sincronismo',
  registers: [register],
});

export const desossaCreated = new client.Counter({
  name: 'pesagem_desossa_created_total',
  help: 'Total de desossa criados',
  registers: [register],
});

export const miudosCreated = new client.Counter({
  name: 'pesagem_miudos_created_total',
  help: 'Total de miudos criados',
  registers: [register],
});

// Auto-sync
export const autoSyncRuns = new client.Counter({
  name: 'pesagem_auto_sync_runs_total',
  help: 'Total de execuções do auto-sync',
  labelNames: ['status'],  // success, error, skipped
  registers: [register],
});

export const autoSyncNextRun = new client.Gauge({
  name: 'pesagem_auto_sync_next_run_timestamp',
  help: 'Timestamp da próxima execução do auto-sync',
  registers: [register],
});

// System Info
export const appInfo = new client.Gauge({
  name: 'pesagem_app_info',
  help: 'Informações da aplicação',
  labelNames: ['version', 'node_version', 'env'],
  registers: [register],
});

// Seta info estático
appInfo.set({ version: '1.0.0', node_version: process.version, env: env.nodeEnv }, 1);

// ===========================================
// HELPERS PARA REGISTRAR MÉTRICAS
// ===========================================

/**
 * Registra métricas de request HTTP
 */
export function recordHttpMetrics(method, route, statusCode, durationMs, reqSize, resSize) {
  const labels = { method, route, status_code: String(statusCode) };
  httpRequestDuration.observe(labels, durationMs / 1000);
  httpRequestsTotal.inc(labels);
  if (reqSize) httpRequestSize.observe({ method, route }, reqSize);
  if (resSize) httpResponseSize.observe({ method, route }, resSize);
}

/**
 * Registra métricas de sync
 */
export function recordSyncMetrics(type, status, durationMs, recordsCount) {
  syncOperationsTotal.inc({ type, status });
  syncDuration.observe({ type }, durationMs / 1000);
  if (recordsCount !== undefined) {
    syncRecordsProcessed.observe({ type }, recordsCount);
  }
}

/**
 * Registra métricas de query Firebird
 */
export function recordFirebirdQuery(operation, durationMs) {
  firebirdQueryDuration.observe({ operation }, durationMs / 1000);
}

/**
 * Registra métricas de query SQLite
 */
export function recordSqliteQuery(operation, table, durationMs) {
  sqliteOperationsTotal.inc({ operation, table });
  sqliteQueryDuration.observe({ operation }, durationMs / 1000);
}

/**
 * Atualiza gauge de embarques pendentes
 */
export function updateEmbarquePending(count) {
  embarquePendingGauge.set(count);
}

/**
 * Atualiza gauge de desossa pendentes
 */
export function updateDesossaPending(count) {
  desossaPendingGauge.set(count);
}

/**
 * Atualiza gauge de miudos pendentes
 */
export function updateMiudosPending(count) {
  miudosPendingGauge.set(count);
}

/**
 * Registra execução de auto-sync
 */
export function recordAutoSyncRun(status) {
  autoSyncRuns.inc({ status });
}

/**
 * Atualiza próxima execução do auto-sync
 */
export function updateAutoSyncNextRun(timestamp) {
  autoSyncNextRun.set(timestamp);
}

export { register };
export default {
  register,
  recordHttpMetrics,
  recordSyncMetrics,
  recordFirebirdQuery,
  recordSqliteQuery,
  updateEmbarquePending,
  updateDesossaPending,
  updateMiudosPending,
  recordAutoSyncRun,
  updateAutoSyncNextRun,
  // Métricas diretas
  httpRequestDuration,
  httpRequestsTotal,
  syncOperationsTotal,
  syncDuration,
  embarqueCreated,
  caixaCreated,
  desossaCreated,
  miudosCreated,
};