import { embarqueRepository } from '../repositories/embarqueRepository.js';
import { firebirdPool } from '../database/firebird.js';
import { auditService } from './auditService.js';
import metrics from '../middleware/metrics.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Service para Upload de Dados (SQLite -> Firebird)
 * Fluxo: embarque -> embarquecx
 * REGRAS CRÍTICAS:
 * 1. Só envia se embarque OU embarquecx não estiverem vazios
 * 2. Transação Firebird atômica (embarque + embarquecx)
 * 3. DT_SINC_REC no Firebird preenchido ao receber
 * 4. Status local 'N' -> 'S' SOMENTE após commit Firebird bem-sucedido
 * 5. Evita duplicidade via status 'N'/'S' no SQLite
 */
export class UploadService {
  constructor() {
    this.embarqueRepo = embarqueRepository;
    this.audit = auditService;
  }

  /**
   * Executa upload completo de embarques
   * @returns {Object} Resultado do sync
   */
  async uploadData() {
    const startTime = Date.now();
    const { syncId, inicio } = this.audit.logStart('UPLOAD');
    let totalRegistros = 0;

    try {
      logger.info({ syncId }, 'Iniciando upload de embarques');

      // ===========================================
      // PASSO 1: Buscar embarques pendentes (status = 'N')
      // ===========================================
      const embarques = this.embarqueRepo.getEmbarquesPendentes();
      logger.info({ syncId, count: embarques.length }, 'Embarques pendentes encontrados');

      // Atualiza métrica de embarques pendentes
      metrics.updateEmbarquePending(embarques.length);

      const numEmbarques = embarques.map(e => e.numembarque);

      // ===========================================
      // PASSO 2: Buscar caixas pendentes dos embarques
      // Sem pais pendentes, o repository também retorna filhos órfãos.
      // ===========================================
      const caixas = this.embarqueRepo.getCaixasPendentes(numEmbarques);
      logger.info({ syncId, count: caixas.length }, 'Caixas pendentes encontradas');

      // REGRA: Só prosigue se há algo para enviar
      if (embarques.length === 0 && caixas.length === 0) {
        logger.info({ syncId }, 'Nenhum dado para enviar');
        this.audit.logSuccess(syncId, 0);
        metrics.recordSyncMetrics('upload', 'success', Date.now() - startTime, 0);
        return {
          success: true,
          syncId,
          embarques: 0,
          caixas: 0,
          message: 'Nenhum dado pendente para sincronizar',
        };
      }

      // ===========================================
      // PASSO 3: Transação Firebird (SERVER)
      // Inserir embarque + embarquecx atomicamente
      // ===========================================
      const fbConn = await firebirdPool.getConnection();
      let transaction = null;
      let committed = false;

      try {
        // Inicia transação Firebird
        transaction = await firebirdPool.beginTransaction(fbConn);
        logger.debug({ syncId, hasTransaction: !!transaction, transactionType: typeof transaction }, 'Firebird transaction created');

        // 3.1 Inserir embarques - CAPTURA CODIGO gerado pelo trigger Firebird
        const codigosEmbarqueFirebird = [];
        for (const emb of embarques) {
          const codigoFirebird = await this.embarqueRepo.insertEmbarqueFirebird(transaction, emb);
          if (codigoFirebird) {
            codigosEmbarqueFirebird.push({ numembarque: emb.numembarque, codigoFirebird });
            logger.debug({ syncId, numembarque: emb.numembarque, codigoFirebird }, 'Embarque inserido no Firebird com CODIGO');
          }
        }
        logger.debug({ syncId, count: embarques.length }, 'Embarques inseridos no Firebird');

        // 3.2 Inserir caixas
        for (const cx of caixas) {
          await this.embarqueRepo.insertCaixaFirebird(transaction, cx);
        }
        logger.debug({ syncId, count: caixas.length }, 'Caixas inseridas no Firebird');

        // 3.3 Commit Firebird
        logger.debug({ syncId }, 'About to commit Firebird transaction');
        await firebirdPool.commit(transaction);
        committed = true;
        logger.info({ syncId }, 'Transação Firebird commitada com sucesso');

        // ===========================================
        // PASSO 4: Atualizar SQLite - CODIGO do Firebird + Status 'S'
        // ===========================================
        logger.debug({ syncId }, 'Updating SQLite with Firebird CODIGO and status S');

        // 4.1 Atualiza CODIGO do Firebird nos embarques locais (para rastreabilidade)
        for (const { numembarque, codigoFirebird } of codigosEmbarqueFirebird) {
          this.embarqueRepo.updateEmbarqueCodigoLocal(numembarque, codigoFirebird);
        }

        // 4.2 Atualiza status para 'S' (sincronizado)
        this.embarqueRepo.updateEmbarquesStatusSincronizado(numEmbarques);
        this.embarqueRepo.updateCaixasStatusSincronizado(caixas);
        logger.debug({ syncId }, 'SQLite CODIGO and status updated');

        totalRegistros = embarques.length + caixas.length;
        this.audit.logSuccess(syncId, totalRegistros);
        metrics.recordSyncMetrics('upload', 'success', Date.now() - startTime, totalRegistros);

        const resultado = {
          success: true,
          syncId,
          embarques: embarques.length,
          caixas: caixas.length,
          totalRegistros,
          message: 'Upload concluído com sucesso',
        };

        logger.info({ syncId, ...resultado }, 'Upload finalizado');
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
      metrics.recordSyncMetrics('upload', 'error', Date.now() - startTime, 0);
      logger.error({ syncId, err: error }, 'Erro no upload');
      throw error;
    }
  }

  /**
   * Testa conectividade com Firebird
   */
  async testConnection() {
    return firebirdPool.testConnection();
  }
}

export const uploadService = new UploadService();
export default uploadService;