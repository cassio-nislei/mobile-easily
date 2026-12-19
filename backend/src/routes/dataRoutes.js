import { sqliteManager } from '../database/sqlite.js';
import { tableNames } from '../config/database.js';
import { validate, auditQuerySchema } from '../middleware/validation.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Converte o updated_at do SQLite (formato 'YYYY-MM-DD HH:MM:SS', em UTC) para
 * ISO 8601, que é o formato exigido pelo schema da resposta. Devolve o agora
 * quando o valor é ausente ou inválido.
 */
const paraIso = (valor) => {
  if (!valor) return new Date().toISOString();

  const bruto = String(valor).trim();
  // Valor já em ISO (ou com offset) é usado como está
  const data = /[Zz]|[+-]\d{2}:?\d{2}$/.test(bruto)
    ? new Date(bruto)
    : new Date(bruto.replace(' ', 'T') + 'Z');

  return Number.isNaN(data.getTime()) ? new Date().toISOString() : data.toISOString();
};

/**
 * Rotas para consumo de dados pelo Mobile (React Native)
 * GET /api/data/pedidos - Lista pedidos com paginação e filtros
 * GET /api/data/itens - Lista itens dos pedidos
 * GET /api/data/clientes - Lista clientes
 * GET /api/data/produtos - Lista produtos
 * GET /api/data/sync-info - Info para delta sync (último DT_SINC_REC)
 */
export async function dataRoutes(app) {
  // ===========================================
  // PEDIDOS (c000056)
  // ===========================================
  app.get('/data/pedidos', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Listar pedidos sincronizados',
      description: 'Retorna pedidos baixados do Firebird para o SQLite local. Suporta paginação, filtro por data e delta sync.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          codcliente: { type: 'integer', minimum: 1, description: 'Filtrar por código do cliente' },
          dtinicio: { type: 'string', format: 'date', description: 'Data inicial do pedido (YYYY-MM-DD)' },
          dtfim: { type: 'string', format: 'date', description: 'Data final do pedido (YYYY-MM-DD)' },
          status: { type: 'string', description: 'Filtrar por status do pedido' },
          since_sync: { type: 'string', format: 'date-time', description: 'Delta sync: apenas pedidos com DT_SINC_REC > timestamp' },
          order_by: { type: 'string', enum: ['numpedido', 'dtpedido', 'DT_SINC_REC'], default: 'numpedido' },
          order_dir: { type: 'string', enum: ['ASC', 'DESC'], default: 'DESC' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  numpedido: { type: 'integer' },
                  codcliente: { type: 'integer' },
                  dtpedido: { type: 'string', format: 'date' },
                  dtentrega: { type: 'string', format: 'date' },
                  status: { type: 'string' },
                  valor_total: { type: 'number' },
                  observacao: { type: 'string' },
                  DT_SINC_REC: { type: 'string', format: 'date-time' },
                  DT_SINC_ENV: { type: 'string', format: 'date-time' },
                  created_at: { type: 'string', format: 'date-time' },
                  updated_at: { type: 'string', format: 'date-time' },
                },
              },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const {
        page = 1,
        limit = 100,
        codcliente,
        dtinicio,
        dtfim,
        status,
        since_sync,
        order_by = 'numpedido',
        order_dir = 'DESC',
      } = request.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const pageSize = Math.min(parseInt(limit), 500);

      // Validação de order_by para evitar SQL injection
      const allowedOrderBy = ['numpedido', 'dtpedido', 'DT_SINC_REC'];
      const safeOrderBy = allowedOrderBy.includes(order_by) ? order_by : 'numpedido';
      const safeOrderDir = order_dir.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

      let where = 'WHERE 1=1';
      const params = [];

      if (codcliente) {
        where += ' AND codcliente = ?';
        params.push(parseInt(codcliente));
      }

      if (dtinicio) {
        where += ' AND dtpedido >= ?';
        params.push(dtinicio);
      }

      if (dtfim) {
        where += ' AND dtpedido <= ?';
        params.push(dtfim);
      }

      if (status) {
        where += ' AND status = ?';
        params.push(status);
      }

      // Delta sync: DT_SINC_REC maior que timestamp informado
      if (since_sync) {
        where += ' AND DT_SINC_REC > ?';
        params.push(since_sync);
      }

      // Total count
      const totalResult = sqliteManager.get(
        `SELECT COUNT(*) as count FROM ${tableNames.pedido} ${where}`,
        params
      );
      const total = totalResult?.count || 0;

      // Dados paginados
      const pedidos = sqliteManager.all(
        `SELECT * FROM ${tableNames.pedido} ${where} ORDER BY ${safeOrderBy} ${safeOrderDir} LIMIT ? OFFSET ?`,
        [...params, pageSize, offset]
      );

      reply.send({
        success: true,
        data: pedidos,
        pagination: {
          page: parseInt(page),
          limit: pageSize,
          total,
          pages: Math.ceil(total / pageSize),
        },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar pedidos');
      throw error;
    }
  });

  // ===========================================
  // ITENS DE PEDIDO (c000057)
  // ===========================================
  app.get('/data/itens', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Listar itens de pedidos sincronizados',
      description: 'Retorna itens dos pedidos. Pode filtrar por numpedido específico ou listar todos.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          numpedido: { type: 'integer', minimum: 1, description: 'Filtrar itens de um pedido específico' },
          codproduto: { type: 'integer', minimum: 1, description: 'Filtrar por código do produto' },
          since_sync: { type: 'string', format: 'date-time', description: 'Delta sync via DT_SINC_REC do pedido pai' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  numpedido: { type: 'integer' },
                  item: { type: 'integer' },
                  codproduto: { type: 'integer' },
                  quantidade: { type: 'number' },
                  peso_liquido: { type: 'number' },
                  peso_bruto: { type: 'number' },
                  valor_unitario: { type: 'number' },
                  valor_total: { type: 'number' },
                },
              },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const {
        page = 1,
        limit = 100,
        numpedido,
        codproduto,
        since_sync,
      } = request.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const pageSize = Math.min(parseInt(limit), 500);

      let where = 'WHERE 1=1';
      const params = [];

      if (numpedido) {
        where += ' AND numpedido = ?';
        params.push(parseInt(numpedido));
      }

      if (codproduto) {
        where += ' AND codproduto = ?';
        params.push(parseInt(codproduto));
      }

      // Delta sync via join com pedidos (DT_SINC_REC do pedido)
      if (since_sync) {
        where += ` AND numpedido IN (SELECT numpedido FROM ${tableNames.pedido} WHERE DT_SINC_REC > ?)`;
        params.push(since_sync);
      }

      const totalResult = sqliteManager.get(
        `SELECT COUNT(*) as count FROM ${tableNames.pedidoItem} ${where}`,
        params
      );
      const total = totalResult?.count || 0;

      const itens = sqliteManager.all(
        `SELECT * FROM ${tableNames.pedidoItem} ${where} ORDER BY numpedido, item LIMIT ? OFFSET ?`,
        [...params, pageSize, offset]
      );

      reply.send({
        success: true,
        data: itens,
        pagination: {
          page: parseInt(page),
          limit: pageSize,
          total,
          pages: Math.ceil(total / pageSize),
        },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar itens');
      throw error;
    }
  });

  // ===========================================
  // CLIENTES (c000007)
  // ===========================================
  app.get('/data/clientes', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Listar clientes sincronizados',
      description: 'Retorna clientes baixados do Firebird.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          ativo: { type: 'string', enum: ['S', 'N'], description: 'Filtrar por status ativo' },
          busca: { type: 'string', description: 'Busca por razão social, fantasia ou CNPJ' },
          codcliente: { type: 'integer', minimum: 1, description: 'Filtrar por código específico' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  codcliente: { type: 'integer' },
                  razao_social: { type: 'string' },
                  nome_fantasia: { type: 'string' },
                  cnpj_cpf: { type: 'string' },
                  endereco: { type: 'string' },
                  cidade: { type: 'string' },
                  uf: { type: 'string' },
                  telefone: { type: 'string' },
                  email: { type: 'string' },
                  ativo: { type: 'string' },
                },
              },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const {
        page = 1,
        limit = 100,
        ativo,
        busca,
        codcliente,
      } = request.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const pageSize = Math.min(parseInt(limit), 500);

      let where = 'WHERE 1=1';
      const params = [];

      if (codcliente) {
        where += ' AND codcliente = ?';
        params.push(parseInt(codcliente));
      }

      if (ativo) {
        where += ' AND ativo = ?';
        params.push(ativo);
      }

      if (busca) {
        where += ' AND (razao_social LIKE ? OR nome_fantasia LIKE ? OR cnpj_cpf LIKE ?)';
        const likeTerm = `%${busca}%`;
        params.push(likeTerm, likeTerm, likeTerm);
      }

      const totalResult = sqliteManager.get(
        `SELECT COUNT(*) as count FROM ${tableNames.cliente} ${where}`,
        params
      );
      const total = totalResult?.count || 0;

      const clientes = sqliteManager.all(
        `SELECT * FROM ${tableNames.cliente} ${where} ORDER BY razao_social LIMIT ? OFFSET ?`,
        [...params, pageSize, offset]
      );

      reply.send({
        success: true,
        data: clientes,
        pagination: {
          page: parseInt(page),
          limit: pageSize,
          total,
          pages: Math.ceil(total / pageSize),
        },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar clientes');
      throw error;
    }
  });

  // ===========================================
  // ESTOQUE (c000100)
  // ===========================================
  app.get('/data/estoque', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Listar estoque sincronizado',
      description: 'Retorna saldos de estoque baixados do Firebird para o SQLite local. Apenas produtos com USA_BALANCA=1 (usa balança) são sincronizados.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          codproduto: { type: 'integer', minimum: 1, description: 'Filtrar por código do produto' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  codproduto: { type: 'integer' },
                  codfilial: { type: 'string', default: '000001', description: 'Código da filial (padrão 000001)' },
                  saldo_atual: { type: 'number' },
                  saldo_reservado: { type: 'number' },
                  saldo_disponivel: { type: 'number' },
                  updated_at: { type: 'string', format: 'date-time' },
                },
              },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const {
        page = 1,
        limit = 100,
        codproduto,
      } = request.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const pageSize = Math.min(parseInt(limit), 500);

      let where = 'WHERE usa_balanca = \'1\'';
      const params = [];

      if (codproduto) {
        where += ' AND codproduto = ?';
        params.push(parseInt(codproduto));
      }

      const totalResult = sqliteManager.get(
        `SELECT COUNT(*) as count FROM ${tableNames.estoque} ${where}`,
        params
      );
      const total = totalResult?.count || 0;

      const estoques = sqliteManager.all(
        `SELECT codproduto, codfilial, saldo_atual, saldo_reservado, saldo_disponivel, updated_at
         FROM ${tableNames.estoque} ${where} ORDER BY codproduto LIMIT ? OFFSET ?`,
        [...params, pageSize, offset]
      );

      // Mapear para formato camelCase e adicionar co_filiacao padrão
      const dadosFormatados = estoques.map((e) => ({
        codproduto: e.codproduto,
        codfilial: e.codfilial ?? '000001',
        saldo_atual: e.saldo_atual,
        saldo_reservado: e.saldo_reservado ?? e.saldo_atual,
        saldo_disponivel: e.saldo_disponivel ?? e.saldo_atual,
        updated_at: paraIso(e.updated_at),
      }));

      reply.send({
        success: true,
        data: dadosFormatados,
        pagination: {
          page: parseInt(page),
          limit: pageSize,
          total,
          pages: Math.ceil(total / pageSize),
        },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar estoque');
      throw error;
    }
  });

  // ===========================================
  // PRODUTOS (c000025)
  // ===========================================
  app.get('/data/produtos', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Listar produtos sincronizados',
      description: 'Retorna produtos baixados do Firebird.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          ativo: { type: 'string', enum: ['S', 'N'], description: 'Filtrar por status ativo' },
          busca: { type: 'string', description: 'Busca por descrição, NCM ou CEST' },
          codproduto: { type: 'integer', minimum: 1, description: 'Filtrar por código específico' },
          codigos: { type: 'string', description: 'Filtrar por múltiplos códigos (separados por vírgula). Ex: 1000,1001,1002' },
          usa_balanca: { type: 'string', enum: ['0', '1'], description: 'Filtrar por uso de balança (1 = usa balança)' },
        },
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  codproduto: { type: 'integer' },
                  descricao: { type: 'string' },
                  unidade: { type: 'string' },
                  ncm: { type: 'string' },
                  cest: { type: 'string' },
                  peso_liquido: { type: 'number' },
                  peso_bruto: { type: 'number' },
                  ativo: { type: 'string' },
                  usa_balanca: { type: 'string' },
                },
              },
            },
            pagination: {
              type: 'object',
              properties: {
                page: { type: 'integer' },
                limit: { type: 'integer' },
                total: { type: 'integer' },
                pages: { type: 'integer' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const {
        page = 1,
        limit = 100,
        ativo,
        busca,
        codproduto,
        codigos,
        usa_balanca,
      } = request.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const pageSize = Math.min(parseInt(limit), 500);

      let where = 'WHERE 1=1';
      const params = [];

      if (codproduto) {
        where += ' AND codproduto = ?';
        params.push(parseInt(codproduto));
      }

      if (codigos) {
        const lista = codigos
          .split(',')
          .map((c) => parseInt(c.trim(), 10))
          .filter((n) => Number.isInteger(n) && n > 0);
        if (lista.length > 0) {
          where += ` AND codproduto IN (${lista.map(() => '?').join(',')})`;
          params.push(...lista);
        }
      }

      if (ativo) {
        where += ' AND ativo = ?';
        params.push(ativo);
      }

      if (busca) {
        where += ' AND (descricao LIKE ? OR ncm LIKE ? OR cest LIKE ?)';
        const likeTerm = `%${busca}%`;
        params.push(likeTerm, likeTerm, likeTerm);
      }

      if (usa_balanca) {
        where += ' AND usa_balanca = ?';
        params.push(usa_balanca);
      }

      const totalResult = sqliteManager.get(
        `SELECT COUNT(*) as count FROM ${tableNames.produto} ${where}`,
        params
      );
      const total = totalResult?.count || 0;

      const produtos = sqliteManager.all(
        `SELECT * FROM ${tableNames.produto} ${where} ORDER BY descricao LIMIT ? OFFSET ?`,
        [...params, pageSize, offset]
      );

      reply.send({
        success: true,
        data: produtos,
        pagination: {
          page: parseInt(page),
          limit: pageSize,
          total,
          pages: Math.ceil(total / pageSize),
        },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar produtos');
      throw error;
    }
  });

  // ===========================================
  // DETALHE DE PEDIDO COM ITENS (Útil para mobile)
  // ===========================================
  app.get('/data/pedidos/:numpedido/completo', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Obter pedido completo com itens',
      description: 'Retorna pedido + todos os itens em uma única chamada. Útil para tela de detalhe no mobile.',
      security: [{ apiKey: [] }],
      params: {
        type: 'object',
        properties: {
          numpedido: { type: 'integer', minimum: 1 },
        },
        required: ['numpedido'],
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                pedido: {
                  type: 'object',
                  properties: {
                    numpedido: { type: 'integer' },
                    codcliente: { type: 'integer' },
                    dtpedido: { type: 'string', format: 'date' },
                    dtentrega: { type: 'string', format: 'date' },
                    status: { type: 'string' },
                    valor_total: { type: 'number' },
                    observacao: { type: 'string' },
                    DT_SINC_REC: { type: 'string', format: 'date-time' },
                    DT_SINC_ENV: { type: 'string', format: 'date-time' },
                  },
                },
                itens: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      numpedido: { type: 'integer' },
                      item: { type: 'integer' },
                      codproduto: { type: 'integer' },
                      quantidade: { type: 'number' },
                      peso_liquido: { type: 'number' },
                      peso_bruto: { type: 'number' },
                      valor_unitario: { type: 'number' },
                      valor_total: { type: 'number' },
                    },
                  },
                },
                cliente: {
                  type: 'object',
                  nullable: true,
                  properties: {
                    codcliente: { type: 'integer' },
                    razao_social: { type: 'string' },
                    nome_fantasia: { type: 'string' },
                    cnpj_cpf: { type: 'string' },
                    endereco: { type: 'string' },
                    cidade: { type: 'string' },
                    uf: { type: 'string' },
                  },
                },
              },
            },
          },
        },
        404: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      const { numpedido } = request.params;
      const numPedidoInt = parseInt(numpedido, 10);

      if (isNaN(numPedidoInt)) {
        return reply.code(400).send({
          success: false,
          error: { message: 'numpedido inválido', code: 'INVALID_ID' },
          timestamp: new Date().toISOString(),
        });
      }

      const pedido = sqliteManager.get(
        `SELECT * FROM ${tableNames.pedido} WHERE numpedido = ?`,
        [numPedidoInt]
      );

      if (!pedido) {
        return reply.code(404).send({
          success: false,
          error: { message: 'Pedido não encontrado', code: 'NOT_FOUND' },
          timestamp: new Date().toISOString(),
        });
      }

      const itens = sqliteManager.all(
        `SELECT * FROM ${tableNames.pedidoItem} WHERE numpedido = ? ORDER BY item`,
        [numPedidoInt]
      );

      const cliente = sqliteManager.get(
        `SELECT codcliente, razao_social, nome_fantasia, cnpj_cpf, endereco, cidade, uf FROM ${tableNames.cliente} WHERE codcliente = ?`,
        [pedido.codcliente]
      );

      reply.send({
        success: true,
        data: { pedido, itens, cliente },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar pedido completo');
      throw error;
    }
  });

  // ===========================================
  // INFO PARA DELTA SYNC
  // ===========================================
  app.get('/data/sync-info', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Informações para sincronismo delta',
      description: 'Retorna timestamps de último sync para o mobile fazer download incremental.',
      security: [{ apiKey: [] }],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                last_pedido_sync: { type: 'string', format: 'date-time', nullable: true, description: 'Último DT_SINC_REC de pedidos' },
                last_item_sync: { type: 'string', format: 'date-time', nullable: true, description: 'Último DT_SINC_REC via join pedidos' },
                last_cliente_sync: { type: 'string', format: 'date-time', nullable: true, description: 'Não aplicável (clientes não têm DT_SINC_REC)' },
                last_produto_sync: { type: 'string', format: 'date-time', nullable: true, description: 'Não aplicável (produtos não têm DT_SINC_REC)' },
                last_desossa_sync: { type: 'string', format: 'date-time', nullable: true, description: 'Última sincronização de desossa' },
                last_miudos_sync: { type: 'string', format: 'date-time', nullable: true, description: 'Última sincronização de miudos' },
                total_pedidos: { type: 'integer' },
                total_itens: { type: 'integer' },
                total_clientes: { type: 'integer' },
                total_produtos: { type: 'integer' },
                total_estoque: { type: 'integer' },
                total_desossa: { type: 'integer' },
                total_miudos: { type: 'integer' },
                last_estoque_sync: { type: 'string', format: 'date-time', nullable: true, description: 'Última sincronização de estoque (carga completa)' },
                server_time: { type: 'string', format: 'date-time' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const lastPedido = sqliteManager.get(
        `SELECT MAX(DT_SINC_REC) as last_sync FROM ${tableNames.pedido}`
      );

      const totals = {
        total_pedidos: (sqliteManager.get(`SELECT COUNT(*) as c FROM ${tableNames.pedido}`) || { c: 0 }).c,
        total_itens: (sqliteManager.get(`SELECT COUNT(*) as c FROM ${tableNames.pedidoItem}`) || { c: 0 }).c,
        total_clientes: (sqliteManager.get(`SELECT COUNT(*) as c FROM ${tableNames.cliente}`) || { c: 0 }).c,
        total_produtos: (sqliteManager.get(`SELECT COUNT(*) as c FROM ${tableNames.produto}`) || { c: 0 }).c,
        total_estoque: (sqliteManager.get(`SELECT COUNT(*) as c FROM ${tableNames.estoque} WHERE usa_balanca = '1'`) || { c: 0 }).c,
      };

      const lastDesossa = sqliteManager.get(
        `SELECT MAX(DATAALTEROU) as last_sync FROM ${tableNames.desossa}`
      );
      const lastMiudos = sqliteManager.get(
        `SELECT MAX(DATAALTEROU) as last_sync FROM ${tableNames.miudos}`
      );
      const totalDesossa = (sqliteManager.get(`SELECT COUNT(*) as c FROM ${tableNames.desossa}`) || { c: 0 }).c;
      const totalMiudos = (sqliteManager.get(`SELECT COUNT(*) as c FROM ${tableNames.miudos}`) || { c: 0 }).c;

      reply.send({
        success: true,
        data: {
          last_pedido_sync: lastPedido?.last_sync || null,
          last_item_sync: lastPedido?.last_sync || null, // Itens herdam do pedido
          last_cliente_sync: null,
          last_produto_sync: null,
          last_estoque_sync: null, // Estoque é carga completa, sem delta sync
          last_desossa_sync: lastDesossa?.last_sync || null,
          last_miudos_sync: lastMiudos?.last_sync || null,
          total_pedidos: totals.total_pedidos,
          total_itens: totals.total_itens,
          total_clientes: totals.total_clientes,
          total_produtos: totals.total_produtos,
          total_estoque: totals.total_estoque,
          total_desossa: totalDesossa,
          total_miudos: totalMiudos,
          server_time: new Date().toISOString(),
        },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar sync info');
      throw error;
    }
  });
}

export default dataRoutes;