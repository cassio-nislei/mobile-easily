import { firebirdPool } from '../database/firebird.js';
import { tableNames } from '../config/database.js';
import {
  areEquivalentSnapshots,
  convertMobileSnapshot,
} from '../services/mobileSyncConverter.js';

const SELECT_BY_GTIN = (table) => `SELECT * FROM ${table} WHERE TRIM(GTINFRIGO) = ?`;

export class MobileFirebirdError extends Error {
  constructor(message, code = 'FIREBIRD_SYNC_INDETERMINATE', options = {}) {
    super(message, options);
    this.name = 'MobileFirebirdError';
    this.code = code;
    this.commitAttempted = options.commitAttempted === true;
  }
}

function rowsOrEmpty(rows) {
  return Array.isArray(rows) ? rows : rows ? [rows] : [];
}

function firebirdCodigo(row) {
  return row?.CODIGO ?? row?.codigo ?? null;
}

function resultForExisting(snapshot, rows) {
  if (rows.length > 0 && rows.every((row) => areEquivalentSnapshots(snapshot.entity, row, snapshot))) {
    return {
      status: 'already_processed',
      code: 'ALREADY_IN_FIREBIRD',
      firebirdCodigo: firebirdCodigo(rows[0]),
      resolution: 'already_processed',
    };
  }
  return {
    status: 'conflict',
    code: 'GTIN_CONFLICT',
    message: 'GTINFRIGO já existe no Firebird com dados diferentes',
    resolution: 'conflict',
  };
}

/**
 * Grava snapshots mobile nas tabelas ERP existentes.
 *
 * Este adapter usa somente tabelas/colunas constantes do código. O CODIGO local
 * nunca é enviado: a chave Firebird continua sob responsabilidade do ERP.
 *
 * REGRA DE NEGÓCIO: ao confirmar um embarque enviado pelo app, o pedido
 * (c000056) referenciado em CODPEDIDO passa a STATUS = '1' para não ser
 * mais baixado pelo app. O UPDATE roda na MESMA transação do INSERT:
 * ou o embarque e o novo status são gravados juntos, ou nada é.
 */
export class MobileFirebirdRepository {
  constructor(pool = firebirdPool) {
    this.pool = pool;
  }

  /**
   * Marca o pedido do embarque como enviado (STATUS = '1') no Firebird.
   * Usa CODPEDIDO com fallback ROMANEIO (mesma convenção do cleanup local
   * removerPedidoLocalConfirmado) e normaliza para a chave VARCHAR(6)
   * zero-padded do ERP. Sem pedido referenciado, é no-op.
   */
  async marcarPedidoEnviado(transaction, snapshot) {
    const referenciado = snapshot.values.CODPEDIDO ?? snapshot.values.ROMANEIO;
    if (referenciado == null) return;
    const codigoPedido = String(referenciado).trim();
    if (!codigoPedido) return;
    await this.pool.queryInTransaction(
      transaction,
      `UPDATE ${tableNames.pedido} SET STATUS = '1' WHERE CODIGO = ?`,
      [codigoPedido.padStart(6, '0')],
    );
  }

  async findByNaturalKey(snapshot) {
    const rows = await this.pool.query(
      SELECT_BY_GTIN(snapshot.table),
      [snapshot.naturalKey.value],
    );
    return rowsOrEmpty(rows);
  }

  async reconcile(snapshot) {
    try {
      const rows = await this.findByNaturalKey(snapshot);
      if (rows.length === 0) return null;
      return resultForExisting(snapshot, rows);
    } catch {
      return null;
    }
  }

  async persist(entity, payload) {
    const snapshot = convertMobileSnapshot(entity, payload);
    const usesCurrentDate = snapshot.entity === 'desossa' || snapshot.entity === 'miudos';
    const expressions = snapshot.columns.map((column) =>
      usesCurrentDate && (column === 'DATAATUAL' || column === 'DATAEMISSAO')
        ? 'CURRENT_DATE'
        : '?',
    );
    const parameters = snapshot.columns
      .filter((column) => !usesCurrentDate || (column !== 'DATAATUAL' && column !== 'DATAEMISSAO'))
      .map((column) => snapshot.values[column]);
    const insertSql = `INSERT INTO ${snapshot.table} (${snapshot.columns.join(', ')}) VALUES (${expressions.join(', ')})`;

    let db = null;
    let transaction = null;
    let commitAttempted = false;
    try {
      db = await this.pool.getConnection();
      transaction = await this.pool.beginTransaction(db);
      const existing = rowsOrEmpty(await this.pool.queryInTransaction(
        transaction,
        SELECT_BY_GTIN(snapshot.table),
        [snapshot.naturalKey.value],
      ));

      if (existing.length > 0) {
        await this.rollbackQuietly(transaction);
        return resultForExisting(snapshot, existing);
      }

      // O CODIGO é gerado pelo trigger BI do ERP e não pode ser enviado no
      // INSERT. Capturamos via RETURNING (Firebird 2.0+), que devolve a chave
      // de forma atômica. Se o servidor/driver não suportar RETURNING, cai no
      // INSERT simples seguido do re-SELECT pelo GTIN (comportamento antigo).
      let insertedRows = [];
      try {
        insertedRows = rowsOrEmpty(await this.pool.queryInTransaction(
          transaction,
          `${insertSql} RETURNING CODIGO`,
          parameters,
        ));
      } catch (returningError) {
        await this.pool.queryInTransaction(transaction, insertSql, parameters);
      }

      if (insertedRows.length === 0) {
        insertedRows = rowsOrEmpty(await this.pool.queryInTransaction(
          transaction,
          SELECT_BY_GTIN(snapshot.table),
          [snapshot.naturalKey.value],
        ));
      }

      // Marca o pedido como enviado ('1') na mesma transação do embarque:
      // se o commit falhar, nem o embarque nem o novo status são gravados.
      await this.marcarPedidoEnviado(transaction, snapshot);

      // A commit callback error is ambiguous: do not rollback after this point.
      commitAttempted = true;
      await this.pool.commit(transaction);
      const inserted = insertedRows[0] ?? {};
      return {
        status: 'accepted',
        code: 'FIREBIRD_COMMITTED',
        firebirdCodigo: firebirdCodigo(inserted),
        resolution: 'firebird_committed',
      };
    } catch (error) {
      if (!commitAttempted) await this.rollbackQuietly(transaction);

      if (commitAttempted) {
        const reconciled = await this.reconcile(snapshot);
        if (reconciled) return reconciled;
      }

      throw new MobileFirebirdError(
        'Não foi possível confirmar a gravação no Firebird; a operação permanecerá pendente',
        commitAttempted ? 'FIREBIRD_COMMIT_INDETERMINATE' : 'FIREBIRD_WRITE_RETRY',
        { cause: error, commitAttempted },
      );
    } finally {
      if (db?.detach) db.detach();
    }
  }

  async rollbackQuietly(transaction) {
    if (!transaction) return;
    try {
      await this.pool.rollback(transaction);
    } catch {
      // O resultado Firebird continua pendente; o próximo retry reconcilia pelo GTIN.
    }
  }
}

export const mobileFirebirdRepository = new MobileFirebirdRepository();
export default mobileFirebirdRepository;
