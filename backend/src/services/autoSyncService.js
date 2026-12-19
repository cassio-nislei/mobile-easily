import cron from 'node-cron';
import { syncController } from './syncController.js';
import metrics from '../middleware/metrics.js';
import { env } from '../config/env.js';
import pino from 'pino';

const logger = pino({ level: env.log.level });

/**
 * Service de Sincronismo Automático (Background)
 * Executa full sync (download cadastrais + upload movimentação) em intervalo configurado
 */
export class AutoSyncService {
  constructor() {
    this.task = null;
    this.enabled = false;
    this.isRunning = false;
    this.lastRun = null;
    this.nextRun = null;
  }

  /**
   * Inicia agendamento automático
   */
  start() {
    const intervalMinutes = env.sync.autoSyncIntervalMinutes;

    if (intervalMinutes <= 0) {
      this.enabled = false;
      logger.info('Auto-sync desabilitado (intervalo <= 0)');
      return;
    }

    // Para task existente se houver
    this.stop();

    // Cron expression: a cada X minutos
    const cronExpression = `*/${intervalMinutes} * * * *`;

    logger.info({ intervalMinutes, cronExpression }, 'Iniciando auto-sync agendado');

    this.task = cron.schedule(cronExpression, async () => {
      await this.runSync();
    }, {
      scheduled: true,
      timezone: 'America/Sao_Paulo',
    });
    this.enabled = true;

    this.updateNextRun();
    logger.info({ nextRun: this.nextRun }, 'Auto-sync agendado');
  }

  /**
   * Para agendamento automático
   */
  stop() {
    if (this.task) {
      this.task.stop();
      this.task = null;
      this.nextRun = null;
      logger.info('Auto-sync parado');
    }
    this.enabled = false;
  }

  /**
   * Executa sincronismo manual (fora do agendamento)
   */
  async runSyncManual() {
    logger.info('Sync manual iniciado');
    return this.runSync();
  }

  /**
   * Executa o sincronismo automático completo (download + upload)
   */
  async runSync() {
    if (this.isRunning) {
      logger.warn('Sync já em execução, pulando');
      metrics.recordAutoSyncRun('skipped');
      return { success: false, message: 'Sync já em execução' };
    }

    this.isRunning = true;
    this.lastRun = new Date().toISOString();

    try {
      logger.info('Executando sincronismo automático completo');
      const result = await syncController.executeFullSync();

      logger.info({ ...result, lastRun: this.lastRun }, 'Auto-sync concluído');
      this.updateNextRun();
      metrics.recordAutoSyncRun(result.success ? 'success' : 'error');

      return result;
    } catch (error) {
      logger.error({ err: error, lastRun: this.lastRun }, 'Erro no auto-sync');
      this.updateNextRun();
      metrics.recordAutoSyncRun('error');
      return { success: false, error: error.message };
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Atualiza próxima execução baseada no cron
   */
  updateNextRun() {
    if (this.task) {
      try {
        const intervalMinutes = env.sync.autoSyncIntervalMinutes;
        const now = new Date();
        const next = new Date(now.getTime() + intervalMinutes * 60 * 1000);
        this.nextRun = next.toISOString();
        metrics.updateAutoSyncNextRun(next.getTime() / 1000);
      } catch {
        this.nextRun = null;
      }
    }
  }

  /**
   * Obtém status do auto-sync
   */
  getStatus() {
    return {
      enabled: this.enabled,
      running: this.isRunning,
      intervalMinutes: env.sync.autoSyncIntervalMinutes,
      lastRun: this.lastRun,
      nextRun: this.nextRun,
    };
  }
}

export const autoSyncService = new AutoSyncService();
export default autoSyncService;