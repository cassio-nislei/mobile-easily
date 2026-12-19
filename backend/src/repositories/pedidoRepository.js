import { sqliteManager } from '../database/sqlite.js';
import { firebirdPool } from '../database/firebird.js';
import { tableNames, syncFields } from '../config/database.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

const textoFirebird = (valor) => {
  if (valor == null) return null;
  return Buffer.isBuffer(valor) ? valor.toString().trim() : String(valor);
};

const numeroFirebird = (valor) => {
  if (valor == null || valor === '') return null;
  const numero = Number(Buffer.isBuffer(valor) ? valor.toString() : valor);
  return Number.isFinite(numero) ? numero : null;
};

/**
 * Repository para operações com Pedidos (c000056) e Itens (c000057)
 * Suporte a download (Firebird→SQLite) para pedidos, itens, clientes e produtos
 * Download (Firebird→SQLite) ATIVO - arquitetura completa de sincronismo
 * Upload-only para: desossa, miudos, embarque, embarquecx
 */
export class PedidoRepository {
  constructor() {
    this.tablePedido = tableNames.pedido;
    this.tableItem = tableNames.pedidoItem;
    this.syncFields = syncFields.download.pedido;
  }

  // ===========================================
  // OPERAÇÕES SQLITE (LOCAL) - DOWNLOAD
  // ===========================================

  /**
   * Obtém numpedidos já sincronizados localmente
   * @returns {Array} Lista de numpedidos
   */
  getLocalNumPedidos() {
    try {
      return sqliteManager.all(
        `SELECT numpedido FROM ${this.tablePedido}`
      ).map(row => row.numpedido);
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar numpedidos locais');
      return [];
    }
  }

  /**
   * Marca pedidos locais como sincronizados (atualiza DT_SINC_REC)
   * @param {Array} numPedidos
   */
  marcarPedidosLocaisComoSincronizados(numPedidos) {
    if (!numPedidos.length) return;

    try {
      const placeholders = numPedidos.map(() => '?').join(',');
      sqliteManager.run(
        `UPDATE ${this.tablePedido} SET DT_SINC_REC = CURRENT_TIMESTAMP WHERE numpedido IN (${placeholders})`,
        numPedidos
      );
      logger.debug({ count: numPedidos.length }, 'Pedidos locais marcados como sincronizados');
    } catch (error) {
      logger.error({ err: error }, 'Erro ao marcar pedidos locais como sincronizados');
    }
  }

  /**
   * Obtém pedidos do Firebird que precisam ser baixados
   * Delta sync via DT_SINC_ENV: baixa se não existe local ou DT_SINC_REC < DT_SINC_ENV
   * @param {Array} localNumPedidos
   * @returns {Array} Pedidos para download
   */
  async getPedidosForDownload(localNumPedidos = []) {
    const cargaInicial = localNumPedidos.length === 0;
    const localSet = new Set(localNumPedidos.map(n => String(n).padStart(6, '0')));

    try {
      // Consulta pedidos com delta sync via DT_SINC_ENV
      // DT_SINC_ENV IS NULL = pedido ainda não marcado como sincronizado no servidor
      // Usa SELECT * + mapeamento no JS porque o nome exato das colunas de
      // data/valor varia entre instâncias do Firebird do cliente.
      const filtrosStatusAutorizado = `STATUS = '0' AND AUTORIZADO = '1'`;
      const filtroDelta = `${this.syncFields.serverEnvField} IS NULL`;

      let query = `
        SELECT * FROM ${this.tablePedido}
        WHERE ${cargaInicial ? filtrosStatusAutorizado : `${filtroDelta} AND ${filtrosStatusAutorizado}`}
        ORDER BY CODIGO
      `;

      // firebirdPool.query gerencia conexão internamente
      const rows = await firebirdPool.query(query);
      logger.debug({ count: rows.length, query }, 'Pedidos encontrados no Firebird');
      const mapped = rows.map((pedido) => ({
        numpedido: textoFirebird(pedido.CODIGO ?? pedido.numpedido),
        codcliente: textoFirebird(pedido.CODCLIENTE ?? pedido.codcliente),
        dtpedido: textoFirebird(pedido.DATA ?? pedido.DTEMISSAO ?? pedido.dtemissao),
        dt_sinc_env: textoFirebird(pedido.DT_SINC_ENV ?? pedido.dt_sinc_env),
      }));
      logger.debug({ count: mapped.length, sample: mapped.slice(0, 3) }, 'Pedidos mapeados para download');
      return mapped;

    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar pedidos para download');
      return [];
    }
  }

  /**
   * Obtém pedidos locais para uso como referência
   * @returns {Array} Pedidos locais
   */
  getLocalPedidosForReferences() {
    try {
      return sqliteManager.all(
        `SELECT numpedido, codcliente FROM ${this.tablePedido}`
      );
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar pedidos locais para referência');
      return [];
    }
  }

  /**
   * Insere pedidos em lote no SQLite
   * @param {Array} pedidos
   */
  insertPedidosBatch(pedidos) {
    if (!pedidos.length) return;

    try {
      const stmt = sqliteManager.prepare(`
        INSERT OR REPLACE INTO ${this.tablePedido}
        (numpedido, codcliente, dtpedido, dt_sinc_env, dt_sinc_rec)
        VALUES (?, ?, ?, ?, datetime('now'))
      `);

      logger.debug({ count: pedidos.length, sample: pedidos.slice(0, 3) }, 'Inserindo pedidos em lote no SQLite');
      const tx = sqliteManager.transaction((pedidosList) => {
        for (const pedido of pedidosList) {
          stmt.run([
            pedido.numpedido,
            pedido.codcliente,
            pedido.dtpedido,
            pedido.dt_sinc_env
          ]);
        }
      });
      tx(pedidos);

      logger.debug({ count: pedidos.length }, 'Pedidos inseridos em lote no SQLite');
    } catch (error) {
      logger.error({ err: error }, 'Erro ao inserir pedidos em lote');
    }
  }

  /**
   * Obtém itens dos pedidos do Firebird
   * @param {Array} numPedidos
   * @returns {Array} Itens
   */
  async getItensByPedidos(numPedidos) {
    if (!numPedidos.length) return [];

    try {
      const placeholders = numPedidos.map(() => '?').join(',');
      // Usa SELECT * + mapeamento defensivo porque o nome da coluna de
      // referência do pedido varia entre Firebirds dos clientes (ex: CODPEDIDO
      // ou CODORCAMENTO). Idêntico ao padrão usado em clienteRepository e
      // produtoRepository.
      const paddedPedidos = numPedidos.map(n => String(n).padStart(6, '0'));
      const sql = `SELECT * FROM ${this.tableItem} WHERE CODORCAMENTO IN (${placeholders})`;
      const rows = await firebirdPool.query(sql, paddedPedidos);
      logger.debug({
        count: rows.length,
        numPedidos,
        paddedPedidos,
        sample: rows.slice(0, 3),
        rawColumns: rows.length > 0 ? Object.keys(rows[0]) : []
      }, 'Itens brutos do Firebird');
      return rows.map((item, index) => {
        // O campo ITEM do Firebird pode ter valores duplicados dentro do mesmo
        // pedido (ex: vários itens com ITEM='001'). Como a PK de c000057 é
        // (numpedido, item), usar o valor do Firebird causaria sobrescrita via
        // INSERT OR REPLACE. Gera um número sequencial único baseado na posição.
        const numeroItem = textoFirebird(item.ITEM ?? item.item);
        const itemUnico = numeroItem ? String(index + 1).padStart(3, '0') : String(index + 1);

        return {
          numpedido: textoFirebird(item.CODORCAMENTO ?? item.CODPEDIDO ?? item.numpedido),
          item: itemUnico,
          codproduto: textoFirebird(item.CODPRODUTO ?? item.codproduto),
          // No Firebird c000057: QTDE = peso líquido (kg), PCS = quantidade de peças.
          // Peso bruto = peso líquido × quantidade.
          quantidade: textoFirebird(item.PCS ?? item.quantidade),
          peso_liquido: textoFirebird(item.QTDE ?? item.peso_liquido),
          peso_bruto: numeroFirebird(item.QTDE) != null && numeroFirebird(item.PCS) != null
            ? String(numeroFirebird(item.QTDE) * numeroFirebird(item.PCS))
            : null,
          valor_unitario: textoFirebird(item.UNITARIO ?? item.valor_unitario),
          valor_total: textoFirebird(item.TOTAL ?? item.valor_total),
        };
      });

    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar itens por pedidos');
      return [];
    }
  }

  /**
   * Obtém itens locais para referência
   * @returns {Array} Itens locais
   */
  getLocalItensForReferences() {
    try {
      return sqliteManager.all(
        `SELECT numpedido, codproduto FROM ${this.tableItem}`
      );
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar itens locais para referência');
      return [];
    }
  }

  /**
   * Insere itens em lote no SQLite
   * @param {Array} itens
   */
  insertItensBatch(itens) {
    if (!itens.length) return;

    try {
      const stmt = sqliteManager.prepare(`
        INSERT OR REPLACE INTO ${this.tableItem}
        (numpedido, item, codproduto, quantidade, peso_liquido, peso_bruto, valor_unitario, valor_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const tx = sqliteManager.transaction((itensList) => {
        for (const item of itensList) {
          stmt.run([
            item.numpedido,
            item.item,
            item.codproduto,
            item.quantidade,
            item.peso_liquido,
            item.peso_bruto,
            item.valor_unitario,
            item.valor_total
          ]);
        }
      });
      tx(itens);

      logger.debug({ count: itens.length }, 'Itens inseridos em lote');
    } catch (error) {
      logger.error({ err: error }, 'Erro ao inserir itens em lote');
    }
  }

  // ===========================================
  // OPERAÇÕES FIREBIRD (SERVER) - APENAS MOBILE SYNC
  // ===========================================

  /**
   * Marca pedidos como enviados (STATUS = '1') no Firebird.
   * Usado pelo mobileSyncService quando embarque é confirmado.
   * O delta NÃO usa "NOT IN (?...)" no Firebird: a lista de numpedidos
   * pode crescer e o Firebird limita os itens de um IN/NOT IN (~1500).
   */
  async marcarPedidosSincronizados(numpedidos) {
    if (!numpedidos.length) return;
    const placeholders = numpedidos.map(() => '?').join(',');
    const db = await firebirdPool.getConnection();
    let transaction;
    try {
      transaction = await firebirdPool.beginTransaction(db);
      await firebirdPool.queryInTransaction(
        transaction,
        `UPDATE ${this.tablePedido}
         SET ${this.syncFields.serverEnvField} = CURRENT_TIMESTAMP
         WHERE CODIGO IN (${placeholders})
           AND ${this.syncFields.serverEnvField} IS NULL`,
        numpedidos.map((numero) => String(numero).padStart(6, '0')),
      );
      await firebirdPool.commit(transaction);
    } catch (error) {
      if (transaction) await firebirdPool.rollback(transaction);
      throw error;
    } finally {
      db.detach();
    }
  }

  /**
   * Verifica conectividade Firebird
   */
  async testFirebirdConnection() {
    return firebirdPool.testConnection();
  }
}

export const pedidoRepository = new PedidoRepository();
export default pedidoRepository;