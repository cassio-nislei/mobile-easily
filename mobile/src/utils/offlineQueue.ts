/**
 * Outbox de sincronização mobile.
 *
 * A fonte de verdade é a tabela SQLite `sync_outbox`. A pesagem insere sua
 * linha e o evento na mesma transação; este módulo apenas reivindica eventos,
 * envia lotes e atualiza seus estados. O AsyncStorage só é consultado uma vez
 * para migrar filas de versões antigas.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as Crypto from 'expo-crypto';
import {
  sendMobileSyncEvents,
  type MobileSyncEventResult,
  type MobileSyncOperation,
} from '../api/syncApi';
import { initDatabase } from '../db/database';
import {
  contarOutboxNaoAceito,
  contarOutboxResumo,
  limparOutboxAceito,
  marcarOutboxAceito,
  marcarOutboxFalho,
  paraMobileSyncOperation,
  registrarOperacaoOutbox,
  reivindicarOutbox,
  type RegistroOutbox,
} from '../db/repositorios/syncOutbox';

export type PendingOperation = MobileSyncOperation;

type LegacyPendingOperation = {
  id: string;
  timestamp: number;
  tipo: 'embarque' | 'caixa';
  dados: Record<string, unknown>;
};

type QueueItem = PendingOperation | LegacyPendingOperation;

export type EnqueueOperation = {
  entity?: 'embarque' | 'embarquecx';
  sourceCodigo?: number | null;
  createdAt?: string;
  operationId?: string;
  payload: Record<string, unknown>;
};

const QUEUE_KEY = 'app_easily_offline_queue';
const DEVICE_ID_KEY = 'app_easily_sync_device_id';
const MOBILE_SYNC_ENTITY = 'embarque' as const;

let filaCarregada = false;
let carregando: Promise<void> | null = null;
let deviceIdCache: string | null = null;
let deviceIdPromise: Promise<string> | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMobileSyncOperation(value: unknown): value is PendingOperation {
  if (!isRecord(value)) return false;
  return (
    typeof value.operationId === 'string' &&
    value.operationId.length > 0 &&
    (value.entity === 'embarque' || value.entity === 'embarquecx') &&
    (typeof value.sourceCodigo === 'number' || value.sourceCodigo === null) &&
    typeof value.createdAt === 'string' &&
    value.createdAt.length > 0 &&
    isRecord(value.payload)
  );
}

function isLegacyPendingOperation(value: unknown): value is LegacyPendingOperation {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.timestamp === 'number' &&
    (value.tipo === 'embarque' || value.tipo === 'caixa') &&
    isRecord(value.dados)
  );
}

function normalizarSourceCodigo(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) ? value : null;
}

function inferirSourceCodigo(payload: Record<string, unknown>): number | null {
  return normalizarSourceCodigo(
    payload.sourceCodigo ?? payload.CODIGO ?? payload.codigo ?? payload.numembarque,
  );
}

function converterOperacaoLegada(item: LegacyPendingOperation): PendingOperation | null {
  if (item.tipo !== 'embarque') return null;
  return {
    operationId: item.id,
    entity: MOBILE_SYNC_ENTITY,
    sourceCodigo: inferirSourceCodigo(item.dados),
    createdAt: new Date(item.timestamp).toISOString(),
    payload: item.dados,
  };
}

/** Migra uma fila AsyncStorage antiga sem torná-la a fonte de verdade. */
async function migrarFilaLegada(): Promise<void> {
  let raw: string | null = null;
  try {
    raw = await AsyncStorage.getItem(QUEUE_KEY);
  } catch {
    return;
  }
  if (!raw) return;

  let persistida: unknown;
  try {
    persistida = JSON.parse(raw) as unknown;
  } catch {
    return;
  }
  if (!Array.isArray(persistida)) return;

  const caixasLegadas: LegacyPendingOperation[] = [];
  for (const item of persistida as QueueItem[]) {
    const operacao = isMobileSyncOperation(item)
      ? item
      : isLegacyPendingOperation(item)
        ? converterOperacaoLegada(item)
        : null;

    if (operacao) {
      registrarOperacaoOutbox({
        operationId: operacao.operationId,
        entity: operacao.entity,
        sourceCodigo: operacao.sourceCodigo,
        createdAt: operacao.createdAt,
        payload: operacao.payload,
      });
    } else if (isLegacyPendingOperation(item) && item.tipo === 'caixa') {
      // Não inventa um evento de embarque para uma caixa sem seu pai.
      caixasLegadas.push(item);
    }
  }

  try {
    if (caixasLegadas.length > 0) {
      await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(caixasLegadas));
    } else {
      await AsyncStorage.removeItem(QUEUE_KEY);
    }
  } catch {
    // O SQLite já recebeu os eventos; deixar a cópia antiga não causa perda.
  }
}

/** Garante que o banco e uma eventual fila legada estejam prontos. */
async function garantirCarregada(): Promise<void> {
  if (filaCarregada) return;
  if (!carregando) {
    carregando = (async () => {
      await initDatabase();
      await migrarFilaLegada();
      filaCarregada = true;
    })();
  }
  try {
    await carregando;
  } finally {
    carregando = null;
  }
}

function gerarDeviceId(): string {
  return `mobile-${Crypto.randomUUID()}`;
}

/** Retorna o deviceId persistido, criando-o uma única vez por instalação. */
export async function getSyncDeviceId(): Promise<string> {
  if (deviceIdCache) return deviceIdCache;
  if (!deviceIdPromise) {
    deviceIdPromise = (async () => {
      try {
        const persistido = await AsyncStorage.getItem(DEVICE_ID_KEY);
        if (persistido?.trim()) {
          deviceIdCache = persistido;
          return persistido;
        }
      } catch {
        // Usa o cache de processo se o storage estiver indisponível.
      }

      const novoDeviceId = gerarDeviceId();
      deviceIdCache = novoDeviceId;
      try {
        await AsyncStorage.setItem(DEVICE_ID_KEY, novoDeviceId);
      } catch {
        // O identificador segue estável durante este processo mesmo sem storage.
      }
      return novoDeviceId;
    })();
  }

  try {
    return await deviceIdPromise;
  } finally {
    deviceIdPromise = null;
  }
}

/**
 * Compatibilidade para chamadas antigas. Os fluxos de pesagem devem preferir
 * `salvarPesagemEmbarque`, que grava a linha e o outbox atomicamente.
 */
export function enqueue(operation: EnqueueOperation): void {
  if (operation.entity && operation.entity !== MOBILE_SYNC_ENTITY) {
    throw new Error(`Entidade de sincronização não suportada: ${operation.entity}`);
  }

  void garantirCarregada()
    .then(() => {
      registrarOperacaoOutbox({
        operationId: operation.operationId,
        entity: operation.entity ?? MOBILE_SYNC_ENTITY,
        sourceCodigo:
          operation.sourceCodigo === undefined
            ? inferirSourceCodigo(operation.payload)
            : normalizarSourceCodigo(operation.sourceCodigo),
        createdAt: operation.createdAt,
        payload: operation.payload,
      });
      scheduleFlush();
    })
    .catch((erro) => console.warn('[offlineQueue] Falha ao registrar operação:', erro));
}

function indexResults(results: MobileSyncEventResult[]): Map<string, MobileSyncEventResult> {
  return new Map(results.map((result) => [result.operationId, result]));
}

function isAcceptedStatus(status: string): boolean {
  // Somente estes estados provam COMMIT ou reconciliação segura no Firebird.
  return new Set(['accepted', 'already_processed']).has(status.trim().toLowerCase());
}

function isIndeterminateStatus(status: string): boolean {
  return new Set(['indeterminate', 'pending', 'pending_firebird', 'processing', 'unknown']).has(
    status.trim().toLowerCase(),
  );
}

function mensagemResultado(result: MobileSyncEventResult | undefined): string | undefined {
  return result?.message;
}

function reagendarRetry(registros: RegistroOutbox[]): void {
  if (registros.length === 0) return;
  const maiorTentativa = Math.max(...registros.map((registro) => registro.attemptCount));
  const atraso = Math.min(60_000, 2_000 * 2 ** Math.min(5, Math.max(0, maiorTentativa - 1)));
  scheduleFlush(atraso);
}

/** Força o envio do outbox SQLite, preservando falhas para retry. */
export async function flushQueue(): Promise<{ success: number; failed: number }> {
  await garantirCarregada();
  if (flushing) return { success: 0, failed: 0 };
  flushing = true;

  try {
    const registros = reivindicarOutbox(100);
    if (registros.length === 0) {
      return { success: 0, failed: contarOutboxNaoAceito() };
    }

    const operations = registros.map(paraMobileSyncOperation);
    let results: MobileSyncEventResult[];
    try {
      results = await sendMobileSyncEvents({
        schemaVersion: 1,
        deviceId: await getSyncDeviceId(),
        operations,
      });
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : 'Falha de transporte';
      for (const registro of registros) {
        marcarOutboxFalho(registro.operationId, 'indeterminate', mensagem);
      }
      console.warn('[offlineQueue] Falha ao enviar lote mobile:', mensagem);
      reagendarRetry(registros);
      return { success: 0, failed: registros.length };
    }

    const resultsByOperation = indexResults(results);
    let success = 0;
    let failed = 0;
    const retry: RegistroOutbox[] = [];

    for (const registro of registros) {
      const result = resultsByOperation.get(registro.operationId);
      const status = result?.status ?? 'indeterminate';
      if (isAcceptedStatus(status)) {
        success++;
        marcarOutboxAceito(registro.operationId, mensagemResultado(result));
      } else if (isIndeterminateStatus(status)) {
        failed++;
        retry.push(registro);
        marcarOutboxFalho(
          registro.operationId,
          'indeterminate',
          mensagemResultado(result) ?? 'Confirmação pendente',
        );
      } else if (status.trim().toLowerCase() === 'rejected') {
        failed++;
        marcarOutboxFalho(
          registro.operationId,
          'rejected',
          mensagemResultado(result) ?? 'Operação rejeitada pelo Firebird',
        );
      } else if (status.trim().toLowerCase() === 'conflict') {
        failed++;
        marcarOutboxFalho(
          registro.operationId,
          'conflict',
          mensagemResultado(result) ?? 'Conflito de chave natural no Firebird',
        );
      } else {
        // Estados desconhecidos nunca podem liberar o outbox. Mantém retry
        // para que uma atualização de contrato não cause perda silenciosa.
        failed++;
        retry.push(registro);
        marcarOutboxFalho(
          registro.operationId,
          'indeterminate',
          mensagemResultado(result) ?? `Estado de confirmação desconhecido: ${status}`,
        );
      }
    }

    reagendarRetry(retry);
    return { success, failed };
  } finally {
    flushing = false;
  }
}

export function scheduleFlush(atraso = 2_000): void {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushQueue().catch(() => {});
  }, atraso);
}

/** Inicia o listener de reconexão; o chamador deve executar o cleanup. */
export function startOfflineQueueListener(): () => void {
  const unsubscribe = NetInfo.addEventListener((state) => {
    if (state.isConnected) {
      console.log('[offlineQueue] Conexão restaurada, fazendo flush...');
      flushQueue().catch(() => {});
    }
  });
  return () => {
    unsubscribe();
    if (flushTimer) {
      clearTimeout(flushTimer);
      flushTimer = null;
    }
  };
}

/** Conta itens locais que ainda não foram aceitos pelo servidor. */
export async function getPendingCount(): Promise<number> {
  await garantirCarregada();
  return contarOutboxNaoAceito();
}

/** Retorna a separação operacional exibida na tela de sincronização. */
export async function getQueueSummary(): Promise<{
  pendentes: number;
  rejeitados: number;
  conflitos: number;
  aceitos: number;
}> {
  await garantirCarregada();
  return contarOutboxResumo();
}

/** Remove apenas eventos já aceitos; nunca apaga itens não confirmados. */
export function clearQueue(): void {
  void garantirCarregada().then(() => {
    limparOutboxAceito();
  });
}
