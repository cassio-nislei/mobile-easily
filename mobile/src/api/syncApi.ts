/**
 * API de Sincronismo - Endpoints /api/sync/*
 * Mapeamento 1:1 com o backend EasyAPI
 */

import { api, ApiSuccessSchema } from './client';
import { z } from 'zod';

// ===========================================
// SCHEMAS ZOD (espelham o backend)
// ===========================================

const DownloadResponseSchema = z.object({
  success: z.boolean(),
  syncId: z.string().optional(),
  pedidos: z.number().int().nonnegative(),
  itens: z.number().int().nonnegative(),
  clientes: z.number().int().nonnegative(),
  produtos: z.number().int().nonnegative(),
  totalRegistros: z.number().int().nonnegative().optional(),
  message: z.string().optional(),
});

const UploadResponseSchema = z.object({
  success: z.boolean(),
  syncId: z.string().optional(),
  embarques: z.number().int().nonnegative(),
  caixas: z.number().int().nonnegative(),
  totalRegistros: z.number().int().nonnegative().optional(),
  message: z.string().optional(),
});

const FullSyncResponseSchema = z.object({
  success: z.boolean(),
  download: DownloadResponseSchema,
  upload: UploadResponseSchema,
  message: z.string().optional(),
});

const MobileSyncOperationSchema = z.object({
  operationId: z.string().min(1),
  entity: z.enum(['embarque', 'embarquecx', 'desossa', 'miudos']),
  sourceCodigo: z.number().int().nullable(),
  createdAt: z.string().min(1),
  payload: z.record(z.unknown()),
});

const MobileSyncEventsRequestSchema = z.object({
  schemaVersion: z.literal(1),
  deviceId: z.string().min(1),
  operations: z.array(MobileSyncOperationSchema),
});

const MobileSyncEventResultSchema = z.object({
  operationId: z.string().min(1),
  status: z.enum([
    'accepted',
    'already_processed',
    'pending_firebird',
    'processing',
    'indeterminate',
    'rejected',
    'conflict',
  ]),
  code: z.string().optional(),
  result: z.string().optional(),
  firebirdStatus: z.string().optional(),
  firebirdTable: z.string().optional(),
  firebirdCodigo: z.union([z.string(), z.number()]).optional(),
  backendId: z.union([z.string(), z.number()]).optional(),
  message: z.string().optional(),
});

// O endpoint responde a lista diretamente. Os envelopes abaixo preservam
// compatibilidade com os serializers usados pelos endpoints legados do
// backend, sem alterar o retorno normalizado para os consumidores mobile.
const MobileSyncEventsResponseSchema = z.union([
  z.array(MobileSyncEventResultSchema),
  z.object({ items: z.array(MobileSyncEventResultSchema) }).transform(({ items }) => items),
  z.object({ results: z.array(MobileSyncEventResultSchema) }).transform(({ results }) => results),
  z.object({ data: z.array(MobileSyncEventResultSchema) }).transform(({ data }) => data),
]);

const AutoSyncStatusSchema = z.object({
  enabled: z.boolean(),
  running: z.boolean(),
  intervalMinutes: z.number().int().nonnegative(),
  lastRun: z.string().nullable().optional(),
  nextRun: z.string().nullable().optional(),
});

const AuditItemSchema = z.object({
  id: z.number().int(),
  sync_id: z.string(),
  tipo: z.enum(['DOWNLOAD', 'UPLOAD']),
  inicio: z.string(),
  fim: z.string().nullable(),
  qtd_registros: z.number().int(),
  erro: z.string().nullable(),
  usuario: z.string().nullable(),
});

const AuditHistoryResponseSchema = z.object({
  success: z.boolean(),
  data: z.array(AuditItemSchema),
});

const AuditStatsSchema = z.object({
  totalSyncs: z.number().int(),
  successfulSyncs: z.number().int(),
  failedSyncs: z.number().int(),
  lastSync: z.string().nullable(),
  totalRegistros: z.number().int(),
});

const SyncInfoSchema = z.object({
  last_pedido_sync: z.string().nullable(),
  last_item_sync: z.string().nullable(),
  last_cliente_sync: z.string().nullable(),
  last_produto_sync: z.string().nullable(),
  total_pedidos: z.number().int(),
  total_itens: z.number().int(),
  total_clientes: z.number().int(),
  total_produtos: z.number().int(),
  server_time: z.string(),
});

// ===========================================
// TIPOS TYPESCRIPT
// ===========================================

export type DownloadResponse = z.infer<typeof DownloadResponseSchema>;
export type UploadResponse = z.infer<typeof UploadResponseSchema>;
export type FullSyncResponse = z.infer<typeof FullSyncResponseSchema>;
export type MobileSyncOperation = z.infer<typeof MobileSyncOperationSchema>;
export type MobileSyncEventsRequest = z.infer<typeof MobileSyncEventsRequestSchema>;
export type MobileSyncEventResult = z.infer<typeof MobileSyncEventResultSchema>;
export type AutoSyncStatus = z.infer<typeof AutoSyncStatusSchema>;
export type AuditItem = z.infer<typeof AuditItemSchema>;
export type AuditHistoryResponse = z.infer<typeof AuditHistoryResponseSchema>;
export type AuditStats = z.infer<typeof AuditStatsSchema>;
export type SyncInfo = z.infer<typeof SyncInfoSchema>;

// ===========================================
// FUNÇÕES DA API
// ===========================================

/**
 * Baixa dados do Firebird para SQLite local (pedidos, itens, clientes, produtos, embarques TIPO=S)
 * POST /api/sync/download
 */
export async function download(): Promise<DownloadResponse> {
  const response = await api.post<DownloadResponse>('/api/sync/download');
  return DownloadResponseSchema.parse(response);
}

/**
 * Envia embarques e caixas do SQLite para Firebird (transação atômica)
 * POST /api/sync/upload
 */
export async function upload(): Promise<UploadResponse> {
  const response = await api.post<UploadResponse>('/api/sync/upload');
  return UploadResponseSchema.parse(response);
}

/**
 * Sincronismo completo: download + upload em sequência com lock único
 * POST /api/sync/full
 */
export async function fullSync(): Promise<FullSyncResponse> {
  const response = await api.post<FullSyncResponse>('/api/sync/full');
  return FullSyncResponseSchema.parse(response);
}

/**
 * Envia o outbox mobile em lote, com resultado individual por operação.
 * POST /api/mobile-sync/events
 */
export async function sendMobileSyncEvents(
  request: MobileSyncEventsRequest,
): Promise<MobileSyncEventResult[]> {
  const body = MobileSyncEventsRequestSchema.parse(request);
  const response = await api.post<unknown>('/api/mobile-sync/events', body);
  return MobileSyncEventsResponseSchema.parse(response);
}

/**
 * Status do auto-sync agendado
 * GET /api/sync/auto/status
 */
export async function getAutoSyncStatus(): Promise<AutoSyncStatus> {
  const response = await api.get<{ success: boolean } & AutoSyncStatus>('/api/sync/auto/status');
  return AutoSyncStatusSchema.parse(response);
}

/**
 * Inicia o agendamento automático de sync
 * POST /api/sync/auto/start
 */
export async function startAutoSync(): Promise<AutoSyncStatus> {
  const response = await api.post<{ success: boolean } & AutoSyncStatus>('/api/sync/auto/start');
  return AutoSyncStatusSchema.parse(response);
}

/**
 * Para o agendamento automático de sync
 * POST /api/sync/auto/stop
 */
export async function stopAutoSync(): Promise<AutoSyncStatus> {
  const response = await api.post<{ success: boolean } & AutoSyncStatus>('/api/sync/auto/stop');
  return AutoSyncStatusSchema.parse(response);
}

/**
 * Executa sincronismo manual (fora do agendamento)
 * POST /api/sync/auto/run
 */
export async function runManualSync(): Promise<FullSyncResponse> {
  const response = await api.post<FullSyncResponse>('/api/sync/auto/run');
  return FullSyncResponseSchema.parse(response);
}

/**
 * Histórico de auditoria de sincronismos
 * GET /api/sync/audit?limit=50&offset=0
 */
export async function getAuditHistory(limit = 50, offset = 0): Promise<AuditItem[]> {
  const response = await api.get<AuditHistoryResponse>(
    `/api/sync/audit?limit=${limit}&offset=${offset}`
  );
  return AuditHistoryResponseSchema.parse(response).data;
}

/**
 * Estatísticas de auditoria
 * GET /api/sync/audit/stats
 */
export async function getAuditStats(): Promise<AuditStats> {
  const response = await api.get<{ success: boolean; data: AuditStats }>('/api/sync/audit/stats');
  return AuditStatsSchema.parse(response.data);
}

/**
 * Informações para delta sync (timestamps últimos syncs)
 * GET /api/data/sync-info
 */
export async function getSyncInfo(): Promise<SyncInfo> {
  const response = await api.get<{ success: boolean; data: SyncInfo }>('/api/data/sync-info');
  return SyncInfoSchema.parse(response.data);
}

// ===========================================
// HELPERS DE ALTO NÍVEL
// ===========================================

/**
 * Executa sync inteligente: verifica se há auto-sync rodando, senão faz fullSync
 */
export async function smartSync(): Promise<FullSyncResponse> {
  const status = await getAutoSyncStatus();
  if (status.running) {
    throw new Error('Sync automático já em execução. Aguarde ou pare o auto-sync.');
  }
  return fullSync();
}

/**
 * Verifica se há dados pendentes de upload localmente
 * (útil para mostrar badge na UI)
 */
export async function hasPendingUpload(): Promise<boolean> {
  try {
    // Usa endpoint de embarques pendentes
    const response = await api.get<{ success: boolean; data: unknown[]; total: number }>(
      '/api/embarque/pendentes/sync'
    );
    return (response.total ?? 0) > 0;
  } catch {
    return false;
  }
}

// Namespace `syncApi`: os consumidores (useSync, SincronizacaoScreen) importam
// `{ syncApi }` daqui. No web esse objeto nunca existiu de fato (o Vite não
// faz typecheck, então o import quebrado passou despercebido) — adicionado na
// porta RN para o uso existente funcionar.
export const syncApi = {
  download,
  upload,
  fullSync,
  sendMobileSyncEvents,
  getAutoSyncStatus,
  startAutoSync,
  stopAutoSync,
  runManualSync,
  getAuditHistory,
  getAuditStats,
  getSyncInfo,
  smartSync,
  hasPendingUpload,
};