/**
 * Repositório do outbox de sincronização (porta do mobile).
 *
 * O outbox vive no mesmo SQLite das pesagens. A operação que grava uma linha
 * de EMBARQUE deve chamar `registrarOperacaoOutbox` dentro da mesma transação;
 * assim um fechamento da página não deixa a pesagem sem evento de retry.
 */

import type { MobileSyncOperation } from '../../api/syncApi';
import { emTransacao, getAll, getOne, run } from '../database';

export type StatusOutbox =
  | 'pending'
  | 'sending'
  | 'accepted'
  | 'failed'
  | 'indeterminate'
  | 'rejected'
  | 'conflict';

export interface RegistroOutbox {
  operationId: string;
  entity: 'embarque' | 'embarquecx';
  sourceCodigo: number | null;
  createdAt: string;
  payload: Record<string, unknown>;
  status: StatusOutbox;
  attemptCount: number;
  lastAttemptAt: string | null;
  lastError: string | null;
  updatedAt: string;
}

type LinhaOutbox = {
  operation_id: string;
  entidade: string;
  source_codigo: number | null;
  payload_json: string;
  status: StatusOutbox;
  attempt_count: number;
  last_attempt_at: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
};

function agoraISO(): string {
  return new Date().toISOString();
}

/**
 * UUID nativo do navegador (contexto seguro). Fallback manual para http://
 * simples ou navegadores antigos — os IDs só precisam ser únicos, não
 * criptograficamente fortes (o backend deduplica por operation_id).
 */
function gerarOperationId(): string {
  const cryptoGlobal = globalThis.crypto;
  if (cryptoGlobal?.randomUUID) {
    return cryptoGlobal.randomUUID();
  }
  if (cryptoGlobal?.getRandomValues) {
    const bytes = cryptoGlobal.getRandomValues(new Uint8Array(16));
    // Marcações de versão 4 e variante RFC 4122
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function converterLinha(linha: LinhaOutbox): RegistroOutbox | null {
  try {
    const payload = JSON.parse(linha.payload_json) as unknown;
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return null;
    if (linha.entidade !== 'embarque' && linha.entidade !== 'embarquecx') return null;
    return {
      operationId: linha.operation_id,
      entity: linha.entidade,
      sourceCodigo: linha.source_codigo,
      createdAt: linha.created_at,
      payload: payload as Record<string, unknown>,
      status: linha.status,
      attemptCount: linha.attempt_count,
      lastAttemptAt: linha.last_attempt_at,
      lastError: linha.last_error,
      updatedAt: linha.updated_at,
    };
  } catch {
    return null;
  }
}

function linhaParaOperacao(linha: RegistroOutbox): MobileSyncOperation {
  return {
    operationId: linha.operationId,
    entity: linha.entity,
    sourceCodigo: linha.sourceCodigo,
    createdAt: linha.createdAt,
    payload: linha.payload,
  };
}

/**
 * Insere um evento no outbox. A função é deliberadamente reentrante: pode ser
 * chamada por um fluxo que já abriu `emTransacao`, mas também é segura isolada.
 */
export function registrarOperacaoOutbox(args: {
  operationId?: string;
  entity?: 'embarque' | 'embarquecx';
  sourceCodigo?: number | null;
  createdAt?: string;
  payload: Record<string, unknown>;
}): string {
  const entity = args.entity ?? 'embarque';
  if (entity !== 'embarque' && entity !== 'embarquecx') {
    throw new Error(`Entidade de sincronização não suportada: ${entity}`);
  }

  const operationId = args.operationId ?? gerarOperationId();
  const createdAt = args.createdAt ?? agoraISO();
  const sourceCodigo = args.sourceCodigo ?? null;

  run(
    `INSERT OR IGNORE INTO sync_outbox
      (operation_id, entidade, source_codigo, payload_json, status, attempt_count,
       last_attempt_at, last_error, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', 0, NULL, NULL, ?, ?)`,
    [operationId, entity, sourceCodigo, JSON.stringify(args.payload), createdAt, createdAt],
  );

  return operationId;
}

/** Registra um evento e executa a operação chamadora dentro de uma transação. */
export function registrarOutboxEmTransacao(args: {
  operationId?: string;
  entity?: 'embarque' | 'embarquecx';
  sourceCodigo?: number | null;
  createdAt?: string;
  payload: Record<string, unknown>;
}): string {
  let operationId = '';
  emTransacao(() => {
    operationId = registrarOperacaoOutbox(args);
  });
  return operationId;
}

/**
 * Remove TODOS os eventos de outbox vinculados a um registro local excluído —
 * inclusive os já aceitos (a exclusão local não desfaz no ERP; o evento aceito
 * apenas já cumpriu sua função de sincronizar). Sem isso, excluir uma pesagem
 * deixava o evento pendente na fila — e a pesagem apagada era enviada ao ERP
 * mesmo assim. Retorna quantos eventos NÃO aceitos foram removidos.
 */
export function removerOutboxPorSource(entity: 'embarque' | 'embarquecx', sourceCodigo: number | null): number {
  if (sourceCodigo === null || Number.isNaN(Number(sourceCodigo))) return 0;
  const antes = getOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM sync_outbox
     WHERE entidade = ? AND source_codigo = ? AND status <> 'accepted'`,
    [entity, sourceCodigo],
  )?.total ?? 0;
  run(
    `DELETE FROM sync_outbox WHERE entidade = ? AND source_codigo = ?`,
    [entity, sourceCodigo],
  );
  return antes;
}

/** Recupera eventos antigos marcados como sending após um crash da página. */
export function recuperarEnviosAbandonados(idadeMs = 5 * 60 * 1000): number {
  const limite = new Date(Date.now() - idadeMs).toISOString();
  const resultado = getOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM sync_outbox
     WHERE status = 'sending' AND updated_at < ?`,
    [limite],
  );
  run(
    `UPDATE sync_outbox
     SET status = 'indeterminate',
         last_error = COALESCE(last_error, 'Envio interrompido; confirmação pendente'),
         updated_at = ?
     WHERE status = 'sending' AND updated_at < ?`,
    [agoraISO(), limite],
  );
  return resultado?.total ?? 0;
}

/**
 * Reivindica um lote para envio. A atualização de status ocorre antes do POST,
 * portanto duas chamadas concorrentes não enviam o mesmo lote normalmente.
 */
export function reivindicarOutbox(limite = 100): RegistroOutbox[] {
  recuperarEnviosAbandonados();
  const candidatos = getAll<LinhaOutbox>(
    `SELECT * FROM sync_outbox
     WHERE status IN ('pending', 'failed', 'indeterminate')
     ORDER BY created_at ASC
     LIMIT ?`,
    [limite],
  );
  if (candidatos.length === 0) return [];

  const ids = candidatos.map((linha) => linha.operation_id);
  const marcacao = agoraISO();
  emTransacao(() => {
    for (const id of ids) {
      run(
        `UPDATE sync_outbox
         SET status = 'sending', attempt_count = attempt_count + 1,
             last_attempt_at = ?, updated_at = ?
         WHERE operation_id = ? AND status IN ('pending', 'failed', 'indeterminate')`,
        [marcacao, marcacao, id],
      );
    }
  });

  return candidatos
    .map((linha) => converterLinha({ ...linha, status: 'sending', attempt_count: linha.attempt_count + 1, last_attempt_at: marcacao, updated_at: marcacao }))
    .filter((linha): linha is RegistroOutbox => linha !== null);
}

export function paraMobileSyncOperation(linha: RegistroOutbox): MobileSyncOperation {
  return linhaParaOperacao(linha);
}

export function marcarOutboxAceito(operationId: string, message?: string): void {
  const agora = agoraISO();
  run(
    `UPDATE sync_outbox
     SET status = 'accepted', last_error = ?, updated_at = ?
     WHERE operation_id = ?`,
    [message ?? null, agora, operationId],
  );
}

export function marcarOutboxFalho(
  operationId: string,
  status: Extract<StatusOutbox, 'failed' | 'indeterminate' | 'rejected' | 'conflict'>,
  message?: string,
): void {
  run(
    `UPDATE sync_outbox
     SET status = ?, last_error = ?, updated_at = ?
     WHERE operation_id = ?`,
    [status, message ?? null, agoraISO(), operationId],
  );
}

export function listarOutbox(statuses?: StatusOutbox[]): RegistroOutbox[] {
  const linhas = statuses?.length
    ? getAll<LinhaOutbox>(
        `SELECT * FROM sync_outbox WHERE status IN (${statuses.map(() => '?').join(', ')}) ORDER BY created_at ASC`,
        statuses,
      )
    : getAll<LinhaOutbox>('SELECT * FROM sync_outbox ORDER BY created_at ASC');
  return linhas.map(converterLinha).filter((linha): linha is RegistroOutbox => linha !== null);
}

export function contarOutboxNaoAceito(): number {
  return (
    getOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM sync_outbox WHERE status <> 'accepted'`,
    )?.total ?? 0
  );
}

export function contarOutboxAceito(): number {
  return (
    getOne<{ total: number }>(
      `SELECT COUNT(*) AS total FROM sync_outbox WHERE status = 'accepted'`,
    )?.total ?? 0
  );
}

export function contarOutboxResumo(): {
  pendentes: number;
  rejeitados: number;
  conflitos: number;
  aceitos: number;
} {
  const row = getOne<{
    pendentes: number;
    rejeitados: number;
    conflitos: number;
    aceitos: number;
  }>(
    `SELECT
       SUM(CASE WHEN status NOT IN ('accepted', 'rejected', 'conflict') THEN 1 ELSE 0 END) AS pendentes,
       SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejeitados,
       SUM(CASE WHEN status = 'conflict' THEN 1 ELSE 0 END) AS conflitos,
       SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS aceitos
     FROM sync_outbox`,
  );
  return {
    pendentes: row?.pendentes ?? 0,
    rejeitados: row?.rejeitados ?? 0,
    conflitos: row?.conflitos ?? 0,
    aceitos: row?.aceitos ?? 0,
  };
}

export function limparOutboxAceito(): number {
  const antes = getOne<{ total: number }>(
    `SELECT COUNT(*) AS total FROM sync_outbox WHERE status = 'accepted'`,
  )?.total ?? 0;
  run(`DELETE FROM sync_outbox WHERE status = 'accepted'`);
  return antes;
}
