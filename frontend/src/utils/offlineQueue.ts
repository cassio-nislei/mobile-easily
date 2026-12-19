/**
 * Outbox de sincronização web (porta do padrão mobile).
 *
 * A fonte de verdade é a tabela SQLite `sync_outbox`. A pesagem insere sua
 * linha em EMBARQUE e o evento na mesma transação (salvarPesagemEmbarque);
 * este módulo apenas reivindica eventos, envia lotes para
 * /api/mobile-sync/events e atualiza seus estados. A fila antiga em
 * localStorage só é lida uma vez, para migrar itens de versões antigas —
 * ela nunca tinha quem a alimentasse, então pesagens salvas offline não
 * chegavam ao servidor.
 */

import { initDatabase } from '../db/database';
import {
  sendMobileSyncEvents,
  type MobileSyncEventResult,
  type MobileSyncOperation,
} from '../api/syncApi';
import {
  contarOutboxNaoAceito,
  contarOutboxResumo,
  limparOutboxAceito,
  listarOutbox,
  marcarOutboxAceito,
  marcarOutboxFalho,
  paraMobileSyncOperation,
  registrarOperacaoOutbox,
  reivindicarOutbox,
  type RegistroOutbox,
} from '../db/repositorios/syncOutbox';
import { carregarConfigServidor, type ConfigServidorDados } from '../db/repositorios/configuracoes';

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

let filaCarregada = false;
let carregando: Promise<void> | null = null;
let deviceIdCache: string | null = null;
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
    entity: 'embarque',
    sourceCodigo: inferirSourceCodigo(item.dados),
    createdAt: new Date(item.timestamp).toISOString(),
    payload: item.dados,
  };
}

/** Migra uma fila localStorage antiga sem torná-la a fonte de verdade. */
function migrarFilaLegada(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(QUEUE_KEY);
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
      localStorage.setItem(QUEUE_KEY, JSON.stringify(caixasLegadas));
    } else {
      localStorage.removeItem(QUEUE_KEY);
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
      migrarFilaLegada();
      filaCarregada = true;
    })();
  }
  try {
    await carregando;
  } finally {
    carregando = null;
  }
}

function gerarUuid(): string {
  const cryptoGlobal = globalThis.crypto;
  if (cryptoGlobal?.randomUUID) return cryptoGlobal.randomUUID();
  if (cryptoGlobal?.getRandomValues) {
    const bytes = cryptoGlobal.getRandomValues(new Uint8Array(16));
    // Marcações de versão 4 e variante RFC 4122 (mesmo tier de gerarOperationId)
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** Retorna o deviceId persistido, criando-o uma única vez por instalação. */
export async function getSyncDeviceId(): Promise<string> {
  if (deviceIdCache) return deviceIdCache;
  try {
    const persistido = localStorage.getItem(DEVICE_ID_KEY);
    if (persistido?.trim()) {
      deviceIdCache = persistido;
      return persistido;
    }
  } catch {
    // Usa o cache de processo se o storage estiver indisponível.
  }

  const novoDeviceId = `web-${gerarUuid()}`;
  deviceIdCache = novoDeviceId;
  try {
    localStorage.setItem(DEVICE_ID_KEY, novoDeviceId);
  } catch {
    // O identificador segue estável durante este processo mesmo sem storage.
  }
  return novoDeviceId;
}

/**
 * Compatibilidade para chamadas antigas. Os fluxos de pesagem devem preferir
 * `salvarPesagemEmbarque`, que grava a linha e o outbox atomicamente.
 */
export function enqueue(operation: EnqueueOperation): void {
  void garantirCarregada()
    .then(() => {
      registrarOperacaoOutbox({
        operationId: operation.operationId,
        entity: operation.entity ?? 'embarque',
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

const TAMANHO_LOTE = 100;
// Limiar da recuperação de envios abandonados (recuperarEnviosAbandonados)
// com folga — linhas 'sending' jovens demais ainda não são reivindicáveis.
const RETOMADA_SENDING_MS = 5 * 60_000 + 30_000;

/**
 * Força o envio do outbox SQLite, preservando falhas para retry. Além do
 * lote, devolve `pendentes` (total ainda não aceito) para exibição na tela
 * de sincronização.
 */
export async function flushQueue(): Promise<{
  success: number;
  failed: number;
  pendentes: number;
}> {
  await garantirCarregada();
  if (flushing) return { success: 0, failed: 0, pendentes: contarOutboxNaoAceito() };
  flushing = true;

  try {
    const registros = reivindicarOutbox(TAMANHO_LOTE);
    if (registros.length === 0) {
      const pendentes = contarOutboxNaoAceito();
      // Sem candidatos mas com eventos não aceitos: são linhas 'sending'
      // recém-criadas (jovens demais para a recuperação de crash). Reagenda
      // pouco depois do limiar para não depender de nova pesagem/reconexão.
      // Rejeitados/conflitos são terminais e não precisam de nova tentativa.
      const recuperaveis = listarOutbox(['pending', 'failed', 'indeterminate', 'sending']);
      if (recuperaveis.length > 0) scheduleFlush(RETOMADA_SENDING_MS);
      return { success: 0, failed: pendentes, pendentes };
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
      console.warn('[offlineQueue] Falha ao enviar lote:', mensagem);
      reagendarRetry(registros);
      return { success: 0, failed: registros.length, pendentes: contarOutboxNaoAceito() };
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
    if (registros.length === TAMANHO_LOTE && retry.length === 0) {
      // Lote cheio = há backlog além dele. Drena o resto na sequência.
      scheduleFlush();
    }
    return { success, failed, pendentes: contarOutboxNaoAceito() };
  } finally {
    flushing = false;
  }
}

function scheduleFlush(atraso = 2_000): void {
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushQueue().catch(() => {});
  }, atraso);
}

/**
 * Agenda um flush do outbox (debounce). Chamado após gravar uma pesagem:
 * sem isso, uma pesagem salva com a conexão ativa ficaria local até a
 * próxima reconexão ou recarregamento da página.
 */
export function agendarFlushOutbox(atraso = 2_000): void {
  void garantirCarregada()
    .then(() => scheduleFlush(atraso))
    .catch(() => {});
}

const INTERVALOS_SYNC_MS: Record<string, number> = {
  'A cada 5 minutos': 5 * 60_000,
  'A cada 15 minutos': 15 * 60_000,
  'A cada 1 hora': 60 * 60_000,
};

function intervaloConfiguradoMs(config: ConfigServidorDados): number {
  return INTERVALOS_SYNC_MS[config.sincronizacaoIntervalo] ?? 15 * 60_000;
}

/**
 * Inicia o listener de sincronização: flush no carregamento, ao reconectar e
 * um intervalo periódico (paridade com o Sincronismo em Background do mobile)
 * que resgata eventos travados em 'sending' por um crash e drena backlogs
 * mesmo sem nova pesagem. Retorna a função de cleanup; o chamador deve
 * executá-la ao desmontar.
 */
export function startOfflineQueueListener(): () => void {
  if (typeof window === 'undefined') return () => {};

  const aoFicarOnline = () => {
    console.log('[offlineQueue] Conexão restaurada, fazendo flush...');
    flushQueue().catch(() => {});
  };
  window.addEventListener('online', aoFicarOnline);

  let intervaloId: ReturnType<typeof setInterval> | null = null;
  void garantirCarregada()
    .then(() => {
      // Tenta escoar o que ficou pendente de uma sessão anterior assim que o
      // banco estiver pronto (a conexão já pode estar ativa desde o carregamento).
      scheduleFlush();

      // Flush periódico conforme a Config. Servidor ("Sincronismo em
      // Background"). É o que resgata linhas 'sending' de um crash quando a
      // aba fica aberta sem nova pesagem nem transição offline→online.
      const config = carregarConfigServidor();
      if (!config.sincronizacaoAuto) return;
      intervaloId = setInterval(() => {
        flushQueue().catch(() => {});
      }, intervaloConfiguradoMs(config));
    })
    .catch(() => {});

  return () => {
    window.removeEventListener('online', aoFicarOnline);
    if (intervaloId) {
      clearInterval(intervaloId);
      intervaloId = null;
    }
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
