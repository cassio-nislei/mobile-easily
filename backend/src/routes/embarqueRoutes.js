import { embarqueRepository } from '../repositories/embarqueRepository.js';
import { sqliteManager } from '../database/sqlite.js';
import { validate, createEmbarqueSchema, createCaixaSchema } from '../middleware/validation.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Rotas para Embarque e Caixas (chamadas pelo app React Native)
 * POST /embarque - Criar novo embarque
 * POST /embarque/caixa - Adicionar caixa ao embarque
 * GET /embarque/:id - Obter embarque com caixas
 * GET /embarque - Listar embarques (com filtros)
 * GET /embarque/pendentes - Listar embarques pendentes de sync
 */
export async function embarqueRoutes(app) {
  // ===========================================
  // CRIAR EMBARQUE
  // ===========================================
  app.post('/embarque', {
    schema: {
      tags: ['Embarque'],
      summary: 'Criar novo embarque',
      description: 'Cria um novo embarque com status pendente (N) para sincronismo posterior.',
      security: [{ apiKey: [] }],
      body: { $ref: 'EmbarqueInput#' },
      response: {
        201: { $ref: 'EmbarqueResponse#' },
        400: { $ref: 'ValidationErrorResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
    preHandler: validate(createEmbarqueSchema),
  }, async (request, reply) => {
    try {
      const embarque = request.body;
      logger.info({ codcliente: embarque.codcliente }, 'Criando novo embarque');

      const result = embarqueRepository.insertEmbarque(embarque);

      reply.code(201).send({
        success: true,
        data: result,
        message: 'Embarque criado com sucesso',
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao criar embarque');
      throw error;
    }
  });

  // ===========================================
  // ADICIONAR CAIXA AO EMBARQUE
  // ===========================================
  app.post('/embarque/caixa', {
    schema: {
      tags: ['Embarque'],
      summary: 'Adicionar caixa ao embarque',
      description: 'Adiciona uma caixa/item a um embarque existente. Status inicial pendente (N).',
      security: [{ apiKey: [] }],
      body: { $ref: 'CaixaInput#' },
      response: {
        201: { $ref: 'EmbarqueResponse#' },
        400: { $ref: 'ValidationErrorResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
    preHandler: validate(createCaixaSchema),
  }, async (request, reply) => {
    try {
      const caixa = request.body;
      logger.info({ numembarque: caixa.numembarque, item: caixa.item }, 'Adicionando caixa ao embarque');

      const result = embarqueRepository.insertCaixa(caixa);

      reply.code(201).send({
        success: true,
        data: result,
        message: 'Caixa adicionada com sucesso',
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao adicionar caixa');
      throw error;
    }
  });

  // ===========================================
  // OBTER EMBARQUE COM CAIXAS
  // ===========================================
  app.get('/embarque/:id', {
    schema: {
      tags: ['Embarque'],
      summary: 'Obter embarque com caixas',
      description: 'Retorna detalhes do embarque incluindo todas as caixas associadas.',
      security: [{ apiKey: [] }],
      params: {
        type: 'object',
        properties: {
          id: { type: 'integer', minimum: 1, description: 'Número do embarque' },
        },
        required: ['id'],
      },
      response: {
        200: { $ref: 'EmbarqueResponse#' },
        400: { $ref: 'ErrorResponse#' },
        404: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      const { id } = request.params;
      const numembarque = parseInt(id, 10);

      if (isNaN(numembarque)) {
        return reply.code(400).send({
          success: false,
          error: { message: 'ID inválido', code: 'INVALID_ID' },
          timestamp: new Date().toISOString(),
        });
      }

      const embarque = sqliteManager.get(
        'SELECT * FROM embarque WHERE numembarque = ?',
        [numembarque]
      );

      if (!embarque) {
        return reply.code(404).send({
          success: false,
          error: { message: 'Embarque não encontrado', code: 'NOT_FOUND' },
          timestamp: new Date().toISOString(),
        });
      }

      const caixas = sqliteManager.all(
        'SELECT * FROM embarquecx WHERE numembarque = ? ORDER BY item',
        [numembarque]
      );

      reply.send({
        success: true,
        data: { ...embarque, caixas },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar embarque');
      throw error;
    }
  });

  // ===========================================
  // LISTAR EMBARQUES (com paginação e filtros)
  // ===========================================
  app.get('/embarque', {
    schema: {
      tags: ['Embarque'],
      summary: 'Listar embarques com paginação e filtros',
      description: 'Lista embarques com suporte a paginação e filtros por status, cliente e datas.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
          status: { type: 'string', enum: ['N', 'S'], description: 'Filtrar por status' },
          codcliente: { type: 'integer', minimum: 1, description: 'Filtrar por código do cliente' },
          dtinicio: { type: 'string', format: 'date', description: 'Data inicial (YYYY-MM-DD)' },
          dtfim: { type: 'string', format: 'date', description: 'Data final (YYYY-MM-DD)' },
        },
      },
      response: {
        200: { $ref: 'EmbarqueListResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      const {
        page = 1,
        limit = 20,
        status,
        codcliente,
        dtinicio,
        dtfim,
      } = request.query;

      const offset = (parseInt(page) - 1) * parseInt(limit);
      const pageSize = Math.min(parseInt(limit), 100);

      let where = 'WHERE 1=1';
      const params = [];

      if (status) {
        where += ' AND status = ?';
        params.push(status);
      }

      if (codcliente) {
        where += ' AND codcliente = ?';
        params.push(parseInt(codcliente));
      }

      if (dtinicio) {
        where += ' AND dtembarque >= ?';
        params.push(dtinicio);
      }

      if (dtfim) {
        where += ' AND dtembarque <= ?';
        params.push(dtfim);
      }

      const total = sqliteManager.get(
        `SELECT COUNT(*) as count FROM embarque ${where}`,
        params
      );

      const embarques = sqliteManager.all(
        `SELECT * FROM embarque ${where} ORDER BY dtembarque DESC, numembarque DESC LIMIT ? OFFSET ?`,
        [...params, pageSize, offset]
      );

      reply.send({
        success: true,
        data: embarques,
        pagination: {
          page: parseInt(page),
          limit: pageSize,
          total: total?.count || 0,
          pages: Math.ceil((total?.count || 0) / pageSize),
        },
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar embarques');
      throw error;
    }
  });

  // ===========================================
  // LISTAR EMBARQUES PENDENTES DE SYNC
  // ===========================================
  app.get('/embarque/pendentes/sync', {
    schema: {
      tags: ['Embarque'],
      summary: 'Listar embarques pendentes de sincronismo',
      description: 'Retorna embarques com status N e suas caixas pendentes, prontos para upload.',
      security: [{ apiKey: [] }],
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
                  numembarque: { type: 'integer' },
                  dtembarque: { type: 'string', format: 'date' },
                  codcliente: { type: 'integer' },
                  placa_veiculo: { type: 'string' },
                  motorista: { type: 'string' },
                  observacao: { type: 'string' },
                  status: { type: 'string', enum: ['N', 'S'] },
                  caixas: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        numembarque: { type: 'integer' },
                        item: { type: 'integer' },
                        codproduto: { type: 'integer' },
                        quantidade: { type: 'integer' },
                        peso_liquido: { type: 'number' },
                        peso_bruto: { type: 'number' },
                        lote: { type: 'string' },
                        validade: { type: 'string', format: 'date' },
                        status: { type: 'string', enum: ['N', 'S'] },
                      },
                    },
                  },
                },
              },
            },
            total: { type: 'integer' },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const embarques = embarqueRepository.getEmbarquesPendentes();

      // Para cada embarque, busca caixas pendentes
      const result = [];
      for (const emb of embarques) {
        const caixas = embarqueRepository.getCaixasPendentes([emb.numembarque]);
        result.push({ ...emb, caixas });
      }

      reply.send({
        success: true,
        data: result,
        total: result.length,
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar embarques pendentes');
      throw error;
    }
  });
}

export default embarqueRoutes;