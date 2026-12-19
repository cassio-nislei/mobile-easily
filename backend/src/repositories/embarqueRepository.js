import { sqliteManager } from '../database/sqlite.js';
import { firebirdPool } from '../database/firebird.js';
import { tableNames, syncFields } from '../config/database.js';
import metrics from '../middleware/metrics.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Repository para operações com Embarque (embarque)
 */
export class EmbarqueRepository {
  constructor() {
    this.table = tableNames.embarque;
    this.tableCx = tableNames.embarqueCx;
    this.syncFields = syncFields.upload.embarque;
  }

  // ===========================================
  // OPERAÇÕES SQLITE LOCAL
  // ===========================================

  /**
   * Busca embarques pendentes de envio (status = 'N')
   */
  getEmbarquesPendentes() {
    return sqliteManager.all(
      `SELECT * FROM ${this.table} WHERE ${this.syncFields.localStatusField} = 'N'`
    );
  }

  /**
   * Busca caixas pendentes dos embarques especificados.
   * Sem pais pendentes, retorna todas as caixas pendentes para não ocultar
   * filhos órfãos ou filhos de embarques já sincronizados.
   */
  getCaixasPendentes(numEmbarques) {
    const syncFieldsCx = syncFields.upload.embarqueCx;
    const params = [];
    let parentFilter = '';

    if (numEmbarques.length) {
      const placeholders = numEmbarques.map(() => '?').join(',');
      parentFilter = ` AND numembarque IN (${placeholders})`;
      params.push(...numEmbarques);
    }

    return sqliteManager.all(
      `SELECT * FROM ${this.tableCx}
       WHERE ${syncFieldsCx.localStatusField} = 'N'
       ${parentFilter}`,
      params
    );
  }

  /**
   * Atualiza status de embarques para 'S' (sincronizado)
   */
  updateEmbarquesStatusSincronizado(numEmbarques) {
    if (!numEmbarques.length) return { changes: 0 };

    const placeholders = numEmbarques.map(() => '?').join(',');
    return sqliteManager.run(
      `UPDATE ${this.table} SET ${this.syncFields.localStatusField} = 'S', updated_at = datetime('now')
       WHERE numembarque IN (${placeholders})`,
      numEmbarques
    );
  }

  /**
   * Atualiza status de caixas para 'S' (sincronizado)
   * NOTA: embarquecx não tem coluna updated_at
   */
  updateCaixasStatusSincronizado(caixas) {
    if (!caixas.length) return { changes: 0 };

    const syncFieldsCx = syncFields.upload.embarqueCx;
    const stmt = sqliteManager.prepare(
      `UPDATE ${this.tableCx} SET ${syncFieldsCx.localStatusField} = 'S'
       WHERE numembarque = ? AND item = ?`
    );

    return sqliteManager.transaction(() => {
      let totalChanges = 0;
      for (const cx of caixas) {
        const result = stmt.run([cx.numembarque, cx.item]);
        totalChanges += result.changes;
      }
      return { changes: totalChanges };
    })();
  }

  /**
   * Insere novo embarque no local (chamado pelo mobile via API)
   */
  insertEmbarque(embarque) {
    const stmt = sqliteManager.prepare(`
      INSERT INTO ${this.table} (
        dtembarque, codcliente, placa_veiculo, motorista, observacao, status
      ) VALUES (?, ?, ?, ?, ?, 'N')
    `);

    const result = stmt.run([
      embarque.dtembarque,
      embarque.codcliente,
      embarque.placa_veiculo,
      embarque.motorista,
      embarque.observacao,
    ]);

    // Métrica: embarque criado
    metrics.embarqueCreated.inc();

    return { numembarque: result.lastInsertRowid, ...embarque, status: 'N' };
  }

  /**
   * Insere nova caixa no local
   * @param {Object} caixa - campos: numembarque, item, codproduto, quantidade, peso_liquido, peso_bruto, lote, validade, status, codigo (opcional)
   */
  insertCaixa(caixa) {
    const stmt = sqliteManager.prepare(`
      INSERT INTO ${this.tableCx} (
        numembarque, item, codproduto, quantidade, peso_liquido,
        peso_bruto, lote, validade, status, codigo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run([
      caixa.numembarque,
      caixa.item,
      caixa.codproduto,
      caixa.quantidade,
      caixa.peso_liquido,
      caixa.peso_bruto,
      caixa.lote,
      caixa.validade,
      caixa.status,
      caixa.codigo ?? null,
    ]);

    // Métrica: caixa criada
    metrics.caixaCreated.inc();

    return { ...caixa, status: caixa.status };
  }

  // ===========================================
  // OPERAÇÕES FIREBIRD (SERVER)
  // ===========================================

  /**
   * Insere embarque no Firebird dentro de transação
   * Mapeia colunas SQLite (snake_case) -> Firebird (maiúsculo/underscore)
   * Colunas Firebird conforme migration 003 comments:
   * EMBARQUE: codigo, codped, romaneio, placa, dataemissao, datavencimento,
   *           codigoproduto, codigocliente, qtdepc, qtdecx, qtdekg, tipolancamento,
   *           gtinfrigo, consilia, alpha, usuario, hora, codempresa, setor,
   *           tipo, cod_produto, valor, rastreia, flag, marca, unidneg, dt_sinc_rec
   * Tabela Firebird é 'EMBARQUE' (maiúsculo), SQLite é 'embarque'
   * NOTA: Firebird ERP não tem DT_SINC_REC - usamos apenas campos conhecidos
   * RETORNA: CODIGO gerado pelo trigger BI do Firebird (via RETURNING)
   */
  async insertEmbarqueFirebird(transaction, embarque) {
    const sql = `
      INSERT INTO EMBARQUE (
        DTembarque,
        CODIGOCLIENTE,
        CODIGO,
        CODPEDIDO,
        ROMANEIO,
        PLACA,
        DATAEMISSAO,
        DATAVENCIMENTO,
        CODIGOPRODUTO,
        CODIGOCLIENTE,
        QTDEPC,
        QTDECX,
        QTDEKG,
        TIPOLANCAMENTO,
        GTINFRIGO,
        CONSILIA,
        ALPHA,
        USUARIO,
        STATUS,
        HORA,
        CODEMPRESA,
        SETOR,
        TIPO,
        COD_PRODUTO,
        VALOR,
        RASTREIA,
        FLAG,
        MARCA,
        UNIDNEG,
        DT_SINC_REC,
        CREATED_AT,
        UPDATED_AT
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now')
      )
      RETURNING CODIGO
    `;

    const result = await firebirdPool.queryInTransaction(transaction, sql, [
      embarque.dtembarque || null,
      embarque.codcliente || null,
      null, // CODIGO (gerado pelo trigger)
      null, // CODPEDIDO
      null, // ROMANEIO
      embarque.placa_veiculo || null,
      embarque.dtembarque || null, // DATAEMISSAO
      null, // DATAVENCIMENTO
      null, // CODIGOPRODUTO
      embarque.codcliente || null, // CODIGOCLIENTE
      null, // QTDEPC
      null, // QTDECX
      null, // QTDEKG
      null, // TIPOLANCAMENTO
      null, // GTINFRIGO
      null, // CONSILIA
      null, // ALPHA
      null, // USUARIO
      null, // HORA
      null, // CODEMPRESA
      null, // SETOR
      'S', // TIPO
      null, // COD_PRODUTO
      null, // VALOR
      null, // RASTREIA
      null, // FLAG
      null, // MARCA
      '000001', // UNIDNEG
      null, // DT_SINC_REC
    ]);

    // node-firebird returns an array of rows; we expect one row with CODIGO
    if (result && result.length > 0) {
      return result[0].CODIGO;
    }
    return null;
  }

  /**
   * Atualiza o CODIGO do Firebird no registro local SQLite
   * Chamado após insertEmbarqueFirebird bem-sucedido para manter rastreabilidade
   */
  updateEmbarqueCodigoLocal(numEmbarque, codigoFirebird) {
    if (!codigoFirebird) return { changes: 0 };

    return sqliteManager.run(
      `UPDATE ${this.table} SET codigo = ?, updated_at = datetime('now')
       WHERE numembarque = ?`,
      [codigoFirebird, numEmbarque]
    );
  }

  /**
   * Insere caixa no Firebird dentro de transação
   * Mapeia colunas SQLite (snake_case) -> Firebird (maiúsculo/underscore)
   * EMBARQUECX usa o mesmo schema do EMBARQUE (conforme migration 003 comment):
   * codigo, codped, romaneio, placa, dataemissao, datavencimento,
   * codigoproduto, codigocliente, qtdepc, qtdecx, qtdekg, tipolancamento,
   * gtinfrigo, consilia, alpha, usuario, hora, codempresa, setor,
   * tipo, cod_produto, valor, rastreia, flag, marca, unidneg, dt_sinc_rec
   * Tabela Firebird é 'EMBARQUECX' (maiúsculo), SQLite é 'embarquecx'
   * NOTA: Firebird ERP tem trigger BI (EMBARQUECX_BI) que gera CODIGO via SEQ_EMBARQUECX.
   * NÃO devemos enviar CODIGO no INSERT - deixar o trigger gerar.
   * Usamos apenas colunas mínimas confirmadas.
   */
  async insertCaixaFirebird(transaction, caixa) {
    const sql = `
      INSERT INTO EMBARQUECX (
        NUMEmbarque,
        ITEM,
        CODIGOPRODUTO,
        CODIGO,
        CODPEDIDO,
        ROMANEIO,
        PLACA,
        DATAEMISSAO,
        DATAVENCIMENTO,
        CODIGOPRODUTO,
        CODIGOCLIENTE,
        QTDEPC,
        QTDECX,
        QTDEKG,
        TIPOLANCAMENTO,
        GTINFRIGO,
        CONSILIA,
        ALPHA,
        USUARIO,
        STATUS,
        HORA,
        CODEMPRESA,
        SETOR,
        TIPO,
        COD_PRODUTO,
        VALOR,
        RASTREIA,
        FLAG,
        MARCA,
        UNIDNEG,
        DT_SINC_REC,
        CREATED_AT,
        UPDATED_AT
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now')
      )
      RETURNING CODIGO
    `;

    const result = await firebirdPool.queryInTransaction(transaction, sql, [
      caixa.numembarque,
      caixa.item,
      caixa.codproduto,
      null, // CODIGO (gerado pelo trigger)
      caixa.numembarque, // CODPEDIDO = numembarque (referência ao embarque)
      null, // ROMANEIO
      caixa.placa_veiculo || null,
      caixa.dtembarque || null, // DATAEMISSAO
      null, // DATAVENCIMENTO
      caixa.codproduto, // CODIGOPRODUTO
      caixa.codcliente, // CODIGOCLIENTE
      caixa.quantidade, // QTDEPC
      1, // QTDECX (cada item = 1 caixa)
      caixa.peso_liquido, // QTDEKG
      null, // TIPOLANCAMENTO
      caixa.gtinfrigo, // GTINFRIGO
      null, // CONSILIA
      null, // ALPHA
      null, // USUARIO
      null, // HORA
      null, // CODEMPRESA
      null, // SETOR
      'S', // TIPO
      null, // COD_PRODUTO
      null, // VALOR
      null, // RASTREIA
      null, // FLAG
      null, // MARCA
      caixa.unidneg || '000001', // UNIDNEG
      null, // DT_SINC_REC
    ]);

    // node-firebird returns an array of rows; we expect one row with CODIGO
    if (result && result.length > 0) {
      return result[0].CODIGO;
    }
    return null;
  }

  /**
   * Busca o CODIGO de uma caixa no Firebird pelo GTINFRIGO e NUMEMBARQUE.
   * Retorna o CODIGO se encontrar, senão null.
   */
  async findCaixaCodigoByGtinfrigoNumembarque(gtinfrigo, numembarque) {
    if (!gtinfrigo) return null;
    const sql = `
      SELECT CODIGO FROM EMBARQUECX
      WHERE GTINFRIGO = ? AND NUMEMBARQUE = ?
    `;
    const result = await firebirdPool.query(sql, [gtinfrigo, numembarque]);
    if (result && result.length > 0) {
      return result[0].CODIGO;
    }
    return null;
  }
}

export const embarqueRepository = new EmbarqueRepository();
export default embarqueRepository;