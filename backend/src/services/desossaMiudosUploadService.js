import { desossaMiudosRepository } from '../repositories/desossaMiudosRepository.js';
import { firebirdPool } from '../database/firebird.js';
import { auditService } from './auditService.js';
import metrics from '../middleware/metrics.js';
import pino from 'pino';
import { env } from '../config/env.js';
import crypto from 'node:crypto';
import { estoqueRepository } from '../repositories/estoqueRepository.js';
import { sqliteManager } from '../database/sqlite.js';

const logger = pino({ level: env.log.level });

/**
 * Service para Upload de Desossa e Miudos (SQLite -> Firebird)
 * Fluxo: desossa -> miudos
 * REGRAS CRÍTICAS (espelhando embarque):
 * 1. Só envia se desossa OU miudos não estiverem vazios (STATUS = 'N')
 * 2. Transação Firebird atômica (desossa + miudos)
 * 3. DT_SINC_REC no Firebird preenchido ao receber (via trigger ou default)
 * 4. Status local 'N' -> 'S' SOMENTE após commit Firebird bem-sucedido
 * 5. Evita duplicidade via STATUS 'N'/'S' no SQLite
 * 6. Valores fixos no Firebird: TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='D',
 *    TIPO=1, MARCA='1', UNITARIO=0, VALOR=0, UNIDNEG='000001'
 */
export class DesossaMiudosUploadService {
  constructor() {
    this.repo = desossaMiudosRepository;
    this.audit = auditService;
  }

  /**
   * Executa upload completo de desossa e miudos
   * @returns {Object} Resultado do sync
   */
  async uploadDesossaMiudos() {
    const startTime = Date.now();
    const { syncId, inicio } = this.audit.logStart('UPLOAD_DESOSSA_MIUDOS');
    let totalRegistros = 0;

    try {
      logger.info({ syncId }, 'Iniciando upload de desossa e miudos');

      // ===========================================
      // PASSO 1: Buscar lançamentos pendentes (STATUS = 'N')
      // ===========================================
      const desossa = this.repo.getDesossaPendentes();
      const miudos = this.repo.getMiudosPendentes();

      logger.info({ syncId, desossa: desossa.length, miudos: miudos.length }, 'Lançamentos pendentes encontrados');

      // Atualiza métricas
      metrics.updateDesossaPending(desossa.length);
      metrics.updateMiudosPending(miudos.length);

      const codigosDesossa = desossa.map(d => d.CODIGO);
      const codigosMiudos = miudos.map(m => m.CODIGO);

      // REGRA: Só prossegue se há algo para enviar
      if (desossa.length === 0 && miudos.length === 0) {
        logger.info({ syncId }, 'Nenhum dado para enviar');
        this.audit.logSuccess(syncId, 0);
        metrics.recordSyncMetrics('upload_desossa_miudos', 'success', Date.now() - startTime, 0);
        return {
          success: true,
          syncId,
          desossa: 0,
          miudos: 0,
          message: 'Nenhum dado pendente para sincronizar',
        };
      }

      // ===========================================
      // PASSO 2: Transação Firebird (SERVER)
      // Inserir desossa + miudos atomicamente
      // ===========================================
      const fbConn = await firebirdPool.getConnection();
      let transaction = null;
      let committed = false;

      try {
        // Inicia transação Firebird
        transaction = await firebirdPool.beginTransaction(fbConn);
        logger.debug({ syncId, hasTransaction: !!transaction }, 'Firebird transaction created');

        // 2.1 Inserir desossa
        for (const d of desossa) {
          await this.repo.insertDesossaFirebird(transaction, d);
        }
        logger.debug({ syncId, count: desossa.length }, 'Desossa inseridas no Firebird');

        // 2.2 Inserir miudos
        for (const m of miudos) {
          await this.repo.insertMiudosFirebird(transaction, m);
        }
        logger.debug({ syncId, count: miudos.length }, 'Miudos inseridos no Firebird');

        // 2.3 Commit Firebird
        logger.debug({ syncId }, 'About to commit Firebird transaction');
        await firebirdPool.commit(transaction);
        committed = true;
        logger.info({ syncId }, 'Transação Firebird commitada com sucesso');

        // ===========================================
        // PASSO 3: Movimentar estoque no Firebird (ENTRADA - sinal +1)
        // Desossa/miudos criados no mobile → movem estoque no ERP (entrada)
        // ===========================================
        logger.debug({ syncId }, 'Movimentando estoque de ENTRADA (desossa/miudos)');
        await this.movimentarEstoqueFirebird(syncId, desossa, miudos);

        // ===========================================
        // PASSO 4: Atualizar status local para 'S' (SOMENTE após sucesso)
        // ===========================================
        logger.debug({ syncId }, 'Updating SQLite STATUS to S');
        this.repo.updateDesossaStatusSincronizado(codigosDesossa);
        this.repo.updateMiudosStatusSincronizado(codigosMiudos);
        logger.debug({ syncId }, 'SQLite STATUS updated');

        totalRegistros = desossa.length + miudos.length;
        this.audit.logSuccess(syncId, totalRegistros);
        metrics.recordSyncMetrics('upload_desossa_miudos', 'success', Date.now() - startTime, totalRegistros);

        const resultado = {
          success: true,
          syncId,
          desossa: desossa.length,
          miudos: miudos.length,
          totalRegistros,
          message: 'Upload de desossa e miudos concluído com sucesso',
        };

        logger.info({ syncId, ...resultado }, 'Upload desossa/miudos finalizado');
        return resultado;

      } catch (error) {
        // Rollback Firebird apenas se ainda não foi commitado
        if (transaction && !committed) {
          await firebirdPool.rollback(transaction);
          logger.error({ syncId, err: error }, 'Rollback Firebird executado');
        } else if (committed) {
          logger.warn({ syncId }, 'Erro após commit - transação já finalizada, não faz rollback');
        }
        throw error;
      } finally {
        // Sempre libera conexão
        fbConn.detach();
      }
    } catch (error) {
      this.audit.logError(syncId, error);
      metrics.recordSyncMetrics('upload_desossa_miudos', 'error', Date.now() - startTime, 0);
      logger.error({ syncId, err: error }, 'Erro no upload desossa/miudos');
      throw error;
    }
  }

  /**
   * Testa conectividade com Firebird
   */
  async testConnection() {
    return firebirdPool.testConnection();
  }

  /**
   * Movimenta estoque no Firebird via INSERT INTO c000032 (trigger dispara C000032_INS).
   * Para desossa/miudos: ENTRADA (sinal = +1, tipoMov = 'E', unidneg = '000001').
   *
   * Idempotência: usa tabela stock_movement_processed com hash (código + sinal).
   *
   * @param {string} syncId - ID da sincronização
   * @param {Array} desossa - Lançamentos de desossa
   * @param {Array} miudos - Lançamentos de miudos
   * @returns {number} Quantidade de movimentações executadas
   */
  async movimentarEstoqueFirebird(syncId, desossa, miudos) {
    const desossaParaMovimentar = desossa || [];
    const miudosParaMovimentar = miudos || [];

    if (desossaParaMovimentar.length === 0 && miudosParaMovimentar.length === 0) {
      logger.info({ syncId }, 'Nenhum item de desossa/miudos para movimentar estoque');
      return 0;
    }

    // Deduplica por COD_PRODUTO: soma QTDEKG e QTDEPC
    const consolidado = new Map();
    const add = (codProduto, qtdeKg, qtdePc, valor) => {
      const key = String(codProduto);
      const cur = consolidado.get(key) || { codProduto, qtdeKg: 0, qtdePc: 0, valor: 0 };
      cur.qtdeKg += Number(qtdeKg) || 0;
      cur.qtdePc += Number(qtdePc) || 0;
      cur.valor = Number(valor) || 0;
      consolidado.set(key, cur);
    };

    for (const d of desossaParaMovimentar) {
      add(d.COD_PRODUTO, d.QTDEKG, d.QTDEPC, d.VALOR || 0);
    }
    for (const m of miudosParaMovimentar) {
      add(m.COD_PRODUTO, m.QTDEKG, m.QTDEPC, m.VALOR || 0);
    }

    const movimentos = Array.from(consolidado.values());
    logger.info({ syncId, count: movimentos.length }, 'Movimentações de estoque (ENTRADA) a executar');

    let executados = 0;

    // Cada movimentação precisa de sua própria sequência e transação
    for (const mov of movimentos) {
      try {
        // Gera hash para idempotência (inclui sinal +1 para diferenciar de saída)
        const movementHash = crypto.createHash('sha256')
          .update(JSON.stringify({ ...mov, sinal: +1 }))
          .digest('hex');

        // Check if this movement has already been processed
        let insertResult;
        try {
          insertResult = sqliteManager.run(
            `INSERT OR IGNORE INTO stock_movement_processed (movement_hash) VALUES (?)`,
            [movementHash]
          );
        } catch (insertError) {
          logger.error({ syncId, err: insertError, codProduto: mov.codProduto, movementHash }, 'Falha ao verificar idempotência do movimento de estoque');
          continue;
        }

        // If the insert did not add a new row, the movement was already processed
        if (insertResult.changes === 0) {
          logger.debug({ syncId, codProduto: mov.codProduto, movementHash }, 'Movimento de estoque já processado, pulando');
          continue;
        }

        // Obtém próxima sequência
        const sequenciaNum = estoqueRepository.getNextSequencia();

        // sinal = +1 para ENTRADA (desossa/miudos credita estoque)
        const sinal = +1;
        const qtdeKg = Number(mov.qtdeKg) * sinal;
        const qtdePc = Number(mov.qtdePc) * sinal;

        const db = await firebirdPool.getConnection();
        try {
          // INSERÇÃO DIRETA na c000032 - trigger C000032_INS movimenta o estoque
          // tipo='E' entrada, unidneg='000001' para entrada
          await firebirdPool.execute(db, `
            INSERT INTO c000032 (
              sequencia, tipo, codproduto, vl_usados, vl_totais,
              qtdekg, qtdepc, unidneg, data_movimento
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          `, [
            sequenciaNum, // sequencia como número inteiro
            'E',                                 // tipo: E=entrada
            String(mov.codProduto),              // codproduto
            Number(mov.valor) || 0,              // vl_usados
            (Number(mov.qtdeKg) * Number(mov.valor)) || 0, // vl_totais
            qtdeKg,                              // qtdekg (positivo para entrada)
            qtdePc,                              // qtdepc (positivo para entrada)
            '000001',                            // unidneg entrada
          ]);
          executados++;
          logger.debug({ syncId, codProduto: mov.codProduto, sinal }, 'Movimento de estoque ENTRADA executado (INSERT c000032)');
        } finally {
          db.detach();
        }
      } catch (error) {
        logger.error({ syncId, err: error, codProduto: mov.codProduto }, 'Erro ao movimentar estoque (entrada)');
        throw error;
      }
    }

    logger.info({ syncId, count: executados }, 'Movimentações de estoque ENTRADA executadas com sucesso');
    return executados;
  }
}

export const desossaMiudosUploadService = new DesossaMiudosUploadService();
export default desossaMiudosUploadService;