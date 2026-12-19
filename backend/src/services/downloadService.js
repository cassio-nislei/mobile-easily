import { pedidoRepository } from '../repositories/pedidoRepository.js';
import { clienteRepository } from '../repositories/clienteRepository.js';
import { produtoRepository } from '../repositories/produtoRepository.js';
import { estoqueRepository } from '../repositories/estoqueRepository.js';
import { auditService } from './auditService.js';
import metrics from '../middleware/metrics.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Service para Download de Dados Cadastrais (Firebird -> SQLite)
 * Fluxo: c000056 (pedidos) → c000057 (itens) → c000007 (clientes) → c000025 (produtos) → c000100 (estoque)
 *
 * NÃO baixa: embarque, embarquecx, desossa, miudos (essas são upload-only: mobile → Firebird)
 * REGRAS CRÍTICAS:
 * 1. c000057 SÓ é baixado se c000056 tiver dados
 * 2. Clientes/produtos só baixados se referenciados nos dados baixados
 * 3. Estoque é baixado sempre (carga completa, não depende de pedidos)
 * 4. DT_SINC_REC local preenchido ao receber
 * 5. Evita duplicidade via DT_SINC_ENV (server) vs DT_SINC_REC (local)
 */
export class DownloadService {
  constructor() {
    this.pedidoRepo = pedidoRepository;
    this.clienteRepo = clienteRepository;
    this.produtoRepo = produtoRepository;
    this.estoqueRepo = estoqueRepository;
    this.audit = auditService;
  }

  /**
   * Executa download completo de dados cadastrais
   * @returns {Object} Resultado do sync
   */
  async downloadData() {
    const startTime = Date.now();
    const { syncId, inicio } = this.audit.logStart('DOWNLOAD');
    let totalRegistros = 0;

    try {
      logger.info({ syncId }, 'Iniciando download de dados cadastrais (pedidos, itens, clientes, produtos)');

      // ===========================================
      // PASSO 1: Obter pedidos já existentes no local
      // ===========================================
      const localNumPedidos = this.pedidoRepo.getLocalNumPedidos();
      logger.debug({ count: localNumPedidos.length }, 'Pedidos já existentes no local');
      await this.pedidoRepo.marcarPedidosLocaisComoSincronizados(localNumPedidos);

      // ===========================================
      // PASSO 2: Baixar pedidos (c000056)
      // ===========================================
      const pedidos = await this.pedidoRepo.getPedidosForDownload(localNumPedidos);
      logger.info({ syncId, count: pedidos.length }, 'Pedidos encontrados para download');

      const pedidosParaReferencias = pedidos.length > 0
        ? pedidos
        : this.pedidoRepo.getLocalPedidosForReferences();

      // ===========================================
      // PASSO 3: Inserir pedidos no SQLite + DT_SINC_REC local
      // ===========================================
      if (pedidos.length > 0) {
        logger.info({ syncId, count: pedidos.length, numpedidos: pedidos.map(p => p.numpedido) }, 'Inserindo pedidos no SQLite');
        this.pedidoRepo.insertPedidosBatch(pedidos);
        // Verifica se os pedidos foram realmente gravados no SQLite
        const pedidosGravados = this.pedidoRepo.getLocalNumPedidos();
        logger.info({ syncId, pedidosGravados: pedidosGravados.length, pedidosEsperados: pedidos.length }, 'Verificação pós-insert: pedidos no SQLite local');
        totalRegistros += pedidos.length;
        logger.debug({ syncId, count: pedidos.length }, 'Pedidos inseridos no SQLite');
      } else {
        logger.info({ syncId }, 'Nenhum pedido para inserir no SQLite');
      }

      // Coleta numpedidos para buscar itens
      const numPedidos = pedidos.map(p => p.numpedido);

      // ===========================================
      // PASSO 4: Baixar itens (c000057) - REGRA: só se veio pedidos
      // ===========================================
      const itens = numPedidos.length > 0
        ? await this.pedidoRepo.getItensByPedidos(numPedidos)
        : [];
      const itensParaReferencias = itens.length > 0
        ? itens
        : this.pedidoRepo.getLocalItensForReferences();
      logger.info({ syncId, count: itens.length }, 'Itens encontrados para download');

      if (itens.length > 0) {
        this.pedidoRepo.insertItensBatch(itens);
        totalRegistros += itens.length;
        logger.debug({ syncId, count: itens.length }, 'Itens inseridos no SQLite');
      }

      // ===========================================
      // PASSO 5: Baixar clientes (c000007) referenciados
      // ===========================================
      const codClientes = [...new Set(pedidosParaReferencias.map(p => p.codcliente))];
      const clientes = await this.clienteRepo.getClientesByCodigos(codClientes);
      logger.info({ syncId, count: clientes.length }, 'Clientes encontrados para download');

      if (clientes.length > 0) {
        this.clienteRepo.insertClientesBatch(clientes);
        totalRegistros += clientes.length;
        logger.debug({ syncId, count: clientes.length }, 'Clientes inseridos no SQLite');
      }

      // ===========================================
      // PASSO 6: Baixar estoque (c000100) - carga completa
      // ===========================================
      // Movido para antes dos produtos para extrair códigos e expandir a lista
      const estoques = await this.estoqueRepo.getEstoqueParaDownload();
      logger.info({ syncId, count: estoques.length }, 'Estoque encontrado para download');

      // ===========================================
      // PASSO 7: Baixar produtos (c000025) referenciados + estoque
      // ===========================================
      // REGRA: Produtos vêm de duas fontes:
      // 1. Itens de pedidos (codProduto dos itens baixados)
      // 2. Produtos que têm estoque (USA_BALANCA = '1')
      const codProdutosPedidos = [...new Set(itensParaReferencias.map(i => i.codproduto))];
      const codProdutosEstoque = [...new Set(estoques.map(e => Number.parseInt(e.codproduto, 10)).filter(c => Number.isFinite(c)))];
      const codProdutos = [...new Set([...codProdutosPedidos, ...codProdutosEstoque])];

      logger.debug(
        { syncId, pedidos: codProdutosPedidos.length, estoque: codProdutosEstoque.length, total: codProdutos.length },
        'Códigos de produto: pedidos + estoque'
      );

      const produtos = await this.produtoRepo.getProdutosByCodigos(codProdutos);
      logger.info({ syncId, count: produtos.length }, 'Produtos encontrados para download');

      if (produtos.length > 0) {
        this.produtoRepo.insertProdutosBatch(produtos);
        totalRegistros += produtos.length;
        logger.debug({ syncId, count: produtos.length }, 'Produtos inseridos no SQLite');
      }

      // ===========================================
      // PASSO 8: Inserir estoque no SQLite
      // ===========================================
      if (estoques.length > 0) {
        const estoqueInserido = this.estoqueRepo.insertEstoqueBatch(estoques);
        totalRegistros += estoques.length;
        logger.debug({ syncId, count: estoques.length, changes: estoqueInserido.changes }, 'Estoque inserido no SQLite');
      }

      // ===========================================
      // FINALIZAÇAO
      // ===========================================
      // Só marca no Firebird depois de todos os dados do lote estarem gravados.
      await this.pedidoRepo.marcarPedidosSincronizados(numPedidos);

      this.audit.logSuccess(syncId, totalRegistros);
      metrics.recordSyncMetrics('download', 'success', Date.now() - startTime, totalRegistros);

      // Prepara detalhes para compensação (Saga) caso upload falhe depois
      const pedidosDetalhes = {
        numpedidos: numPedidos,
      };

      const resultado = {
        success: true,
        syncId,
        pedidos: pedidos.length,
        itens: itens.length,
        clientes: clientes.length,
        produtos: produtos.length,
        estoque: estoques.length,
        totalRegistros,
        // Detalhes para compensação (Saga pattern)
        pedidosDetalhes,
        message: pedidos.length > 0 ? 'Download de dados cadastrais concluído' : 'Cadastros já atualizados',
      };

      logger.info({ syncId, ...resultado }, 'Download finalizado');
      return resultado;

    } catch (error) {
      this.audit.logError(syncId, error);
      metrics.recordSyncMetrics('download', 'error', Date.now() - startTime, 0);
      logger.error({ syncId, err: error }, 'Erro no download');
      throw error;
    }
  }

  /**
   * Testa conectividade com Firebird
   */
  async testConnection() {
    return this.pedidoRepo.testFirebirdConnection();
  }
}

export const downloadService = new DownloadService();
export default downloadService;