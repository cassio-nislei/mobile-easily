import { sqliteManager } from '../database/sqlite.js';
import { tableNames } from '../config/database.js';
import { desossaMiudosRepository } from '../repositories/desossaMiudosRepository.js';
import { validate, createDesossaSchema, createMiudosSchema } from '../middleware/validation.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Rotas para consumo de dados DESOSSA e MIUDOS pelo Mobile (React Native)
 * GET /api/data/desossa - Lista lancamentos de desossa
 * GET /api/data/miudos - Lista lancamentos de miudos
 * GET /api/data/desossa/:codigo - Detalhe de desossa
 * GET /api/data/miudos/:codigo - Detalhe de miudos
 */
export async function desossaMiudosRoutes(app) {
  // ===========================================
  // DESOSSA - Listagem paginada com filtros
  // ===========================================
  app.get('/data/desossa', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Listar lancamentos de desossa sincronizados',
      description: 'Retorna lancamentos de desossa baixados do Firebird para o SQLite local. Suporta paginação, filtro por produto, status, marca e data.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          codigoproduto: { type: 'string', description: 'Filtrar por código do produto (CODIGOPRODUTO)' },
          status: { type: 'string', description: 'Filtrar por status do lancamento' },
          marca: { type: 'string', description: 'Filtrar por marca' },
          dtinicio: { type: 'string', format: 'date', description: 'Data inicial de emissao (YYYY-MM-DD)' },
          dtfim: { type: 'string', format: 'date', description: 'Data final de emissao (YYYY-MM-DD)' },
          order_by: { type: 'string', enum: ['CODIGO', 'DATAEMISSAO', 'DATAATUAL', 'CODIGOPRODUTO'], default: 'CODIGO' },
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
                  CODIGO: { type: 'integer' },
                  DATAATUAL: { type: 'string', format: 'date' },
                  DATAEMISSAO: { type: 'string', format: 'date' },
                  CODIGOPRODUTO: { type: 'string' },
                  TURNO: { type: 'integer' },
                  QTDEPC: { type: 'integer' },
                  QTDEKG: { type: 'number' },
                  QTDECX: { type: 'integer' },
                  LANCAMENTO: { type: 'string' },
                  HORA: { type: 'string' },
                  GTINFRIGO: { type: 'string' },
                  USUARIO: { type: 'string' },
                  STATUS: { type: 'string' },
                  TIPO: { type: 'integer' },
                  COD_PRODUTO: { type: 'integer' },
                  MARCA: { type: 'string' },
                  LOTE: { type: 'string' },
                  ESTOQUE: { type: 'integer' },
                  DATAALTEROU: { type: 'string', format: 'date' },
                  HORAALTEROU: { type: 'string' },
                  QTDEKG_ANT: { type: 'number' },
                  CONCILIADO: { type: 'integer' },
                  UNITARIO: { type: 'number' },
                  VALOR: { type: 'number' },
                  UNIDNEG: { type: 'string' },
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
      const result = desossaMiudosRepository.listDesossa(request.query);
      reply.send({ success: true, ...result });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar desossa');
      throw error;
    }
  });

  // ===========================================
  // MIUDOS - Listagem paginada com filtros
  // ===========================================
  app.get('/data/miudos', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Listar lancamentos de miudos sincronizados',
      description: 'Retorna lancamentos de miudos baixados do Firebird para o SQLite local. Suporta paginação, filtro por produto, status, marca, data e contrato.',
      security: [{ apiKey: [] }],
      querystring: {
        type: 'object',
        properties: {
          page: { type: 'integer', minimum: 1, default: 1 },
          limit: { type: 'integer', minimum: 1, maximum: 500, default: 100 },
          codigoproduto: { type: 'string', description: 'Filtrar por código do produto (CODIGOPRODUTO)' },
          status: { type: 'string', description: 'Filtrar por status do lancamento' },
          marca: { type: 'string', description: 'Filtrar por marca' },
          dtinicio: { type: 'string', format: 'date', description: 'Data inicial de emissao (YYYY-MM-DD)' },
          dtfim: { type: 'string', format: 'date', description: 'Data final de emissao (YYYY-MM-DD)' },
          codcontrato: { type: 'integer', description: 'Filtrar por código do contrato' },
          order_by: { type: 'string', enum: ['CODIGO', 'DATAEMISSAO', 'DATAATUAL', 'CODIGOPRODUTO'], default: 'CODIGO' },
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
                  CODIGO: { type: 'integer' },
                  DATAATUAL: { type: 'string', format: 'date' },
                  DATAEMISSAO: { type: 'string', format: 'date' },
                  CODIGOPRODUTO: { type: 'string' },
                  TURNO: { type: 'integer' },
                  QTDEPC: { type: 'integer' },
                  QTDEKG: { type: 'number' },
                  QTDECX: { type: 'integer' },
                  LANCAMENTO: { type: 'string' },
                  HORA: { type: 'string' },
                  GTINFRIGO: { type: 'string' },
                  USUARIO: { type: 'string' },
                  STATUS: { type: 'string' },
                  TIPO: { type: 'integer' },
                  COD_PRODUTO: { type: 'integer' },
                  MARCA: { type: 'string' },
                  LOTE: { type: 'string' },
                  ESTOQUE: { type: 'integer' },
                  DATAALTEROU: { type: 'string', format: 'date' },
                  HORAALTEROU: { type: 'string' },
                  QTDEKG_ANT: { type: 'number' },
                  CODCONTRATO: { type: 'integer' },
                  UNITARIO: { type: 'number' },
                  VALOR: { type: 'number' },
                  CONCILIADO: { type: 'integer' },
                  UNIDNEG: { type: 'string' },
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
      const result = desossaMiudosRepository.listMiudos(request.query);
      reply.send({ success: true, ...result });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar miudos');
      throw error;
    }
  });

  // ===========================================
  // DESOSSA - Detalhe por CODIGO
  // ===========================================
  app.get('/data/desossa/:codigo', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Obter lancamento de desossa por CODIGO',
      description: 'Retorna um lancamento de desossa específico pelo seu CODIGO (PK).',
      security: [{ apiKey: [] }],
      params: {
        type: 'object',
        properties: {
          codigo: { type: 'integer', minimum: 1 },
        },
        required: ['codigo'],
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                CODIGO: { type: 'integer' },
                DATAATUAL: { type: 'string', format: 'date' },
                DATAEMISSAO: { type: 'string', format: 'date' },
                CODIGOPRODUTO: { type: 'string' },
                TURNO: { type: 'integer' },
                QTDEPC: { type: 'integer' },
                QTDEKG: { type: 'number' },
                QTDECX: { type: 'integer' },
                LANCAMENTO: { type: 'string' },
                HORA: { type: 'string' },
                GTINFRIGO: { type: 'string' },
                USUARIO: { type: 'string' },
                STATUS: { type: 'string' },
                TIPO: { type: 'integer' },
                COD_PRODUTO: { type: 'integer' },
                MARCA: { type: 'string' },
                LOTE: { type: 'string' },
                ESTOQUE: { type: 'integer' },
                DATAALTEROU: { type: 'string', format: 'date' },
                HORAALTEROU: { type: 'string' },
                QTDEKG_ANT: { type: 'number' },
                CONCILIADO: { type: 'integer' },
                UNITARIO: { type: 'number' },
                VALOR: { type: 'number' },
                UNIDNEG: { type: 'string' },
              },
            },
          },
        },
        404: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      const { codigo } = request.params;
      const codigoInt = parseInt(codigo, 10);

      if (isNaN(codigoInt)) {
        return reply.code(400).send({
          success: false,
          error: { message: 'CODIGO inválido', code: 'INVALID_ID' },
          timestamp: new Date().toISOString(),
        });
      }

      const row = desossaMiudosRepository.getDesossaByCodigo(codigoInt);

      if (!row) {
        return reply.code(404).send({
          success: false,
          error: { message: 'Lancamento de desossa não encontrado', code: 'NOT_FOUND' },
          timestamp: new Date().toISOString(),
        });
      }

      reply.send({ success: true, data: row });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar desossa por CODIGO');
      throw error;
    }
  });

  // ===========================================
  // MIUDOS - Detalhe por CODIGO
  // ===========================================
  app.get('/data/miudos/:codigo', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Obter lancamento de miudos por CODIGO',
      description: 'Retorna um lancamento de miudos específico pelo seu CODIGO (PK).',
      security: [{ apiKey: [] }],
      params: {
        type: 'object',
        properties: {
          codigo: { type: 'integer', minimum: 1 },
        },
        required: ['codigo'],
      },
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'object',
              properties: {
                CODIGO: { type: 'integer' },
                DATAATUAL: { type: 'string', format: 'date' },
                DATAEMISSAO: { type: 'string', format: 'date' },
                CODIGOPRODUTO: { type: 'string' },
                TURNO: { type: 'integer' },
                QTDEPC: { type: 'integer' },
                QTDEKG: { type: 'number' },
                QTDECX: { type: 'integer' },
                LANCAMENTO: { type: 'string' },
                HORA: { type: 'string' },
                GTINFRIGO: { type: 'string' },
                USUARIO: { type: 'string' },
                STATUS: { type: 'string' },
                TIPO: { type: 'integer' },
                COD_PRODUTO: { type: 'integer' },
                MARCA: { type: 'string' },
                LOTE: { type: 'string' },
                ESTOQUE: { type: 'integer' },
                DATAALTEROU: { type: 'string', format: 'date' },
                HORAALTEROU: { type: 'string' },
                QTDEKG_ANT: { type: 'number' },
                CODCONTRATO: { type: 'integer' },
                UNITARIO: { type: 'number' },
                VALOR: { type: 'number' },
                CONCILIADO: { type: 'integer' },
                UNIDNEG: { type: 'string' },
              },
            },
          },
        },
        404: { $ref: 'ErrorResponse#' },
      },
    },
  }, async (request, reply) => {
    try {
      const { codigo } = request.params;
      const codigoInt = parseInt(codigo, 10);

      if (isNaN(codigoInt)) {
        return reply.code(400).send({
          success: false,
          error: { message: 'CODIGO inválido', code: 'INVALID_ID' },
          timestamp: new Date().toISOString(),
        });
      }

      const row = desossaMiudosRepository.getMiudosByCodigo(codigoInt);

      if (!row) {
        return reply.code(404).send({
          success: false,
          error: { message: 'Lancamento de miudos não encontrado', code: 'NOT_FOUND' },
          timestamp: new Date().toISOString(),
        });
      }

      reply.send({ success: true, data: row });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao buscar miudos por CODIGO');
      throw error;
    }
  });

  // ===========================================
  // DESOSSA - Contagem por STATUS (para filtros)
  // ===========================================
  app.get('/data/desossa/meta/status-count', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Contagem de desossa por STATUS',
      description: 'Retorna contagem de lancamentos agrupados por STATUS para construir filtros.',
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
                  STATUS: { type: 'string' },
                  total: { type: 'integer' },
                },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const result = desossaMiudosRepository.countByStatus(tableNames.desossa);
      reply.send({ success: true, data: result });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao contar desossa por status');
      throw error;
    }
  });

  // ===========================================
  // MIUDOS - Contagem por STATUS (para filtros)
  // ===========================================
  app.get('/data/miudos/meta/status-count', {
    schema: {
      tags: ['Data - Mobile'],
      summary: 'Contagem de miudos por STATUS',
      description: 'Retorna contagem de lancamentos agrupados por STATUS para construir filtros.',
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
                  STATUS: { type: 'string' },
                  total: { type: 'integer' },
                },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const result = desossaMiudosRepository.countByStatus(tableNames.miudos);
      reply.send({ success: true, data: result });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao contar miudos por status');
      throw error;
    }
  });

  // ===========================================
  // CRIAR DESOSSA (Mobile cria localmente)
  // ===========================================
  app.post('/data/desossa', {
    schema: {
      tags: ['Desossa'],
      summary: 'Criar novo lançamento de desossa',
      description: 'Cria um novo lançamento de desossa com STATUS pendente (N) para sincronismo posterior.',
      security: [{ apiKey: [] }],
      body: { $ref: 'DesossaInput#' },
      response: {
        201: { $ref: 'DesossaResponse#' },
        400: { $ref: 'ValidationErrorResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
    preHandler: validate(createDesossaSchema),
  }, async (request, reply) => {
    try {
      const lancamento = request.body;
      logger.info({ codigoproduto: lancamento.CODIGOPRODUTO }, 'Criando novo lançamento de desossa');

      const result = desossaMiudosRepository.insertDesossaLocal(lancamento);

      reply.code(201).send({
        success: true,
        data: result,
        message: 'Desossa criada com sucesso',
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao criar desossa');
      throw error;
    }
  });

  // ===========================================
  // CRIAR MIUDOS (Mobile cria localmente)
  // ===========================================
  app.post('/data/miudos', {
    schema: {
      tags: ['Miudos'],
      summary: 'Criar novo lançamento de miudos',
      description: 'Cria um novo lançamento de miudos com STATUS pendente (N) para sincronismo posterior.',
      security: [{ apiKey: [] }],
      body: { $ref: 'MiudosInput#' },
      response: {
        201: { $ref: 'MiudosResponse#' },
        400: { $ref: 'ValidationErrorResponse#' },
        500: { $ref: 'ErrorResponse#' },
      },
    },
    preHandler: validate(createMiudosSchema),
  }, async (request, reply) => {
    try {
      const lancamento = request.body;
      logger.info({ codigoproduto: lancamento.CODIGOPRODUTO }, 'Criando novo lançamento de miudos');

      const result = desossaMiudosRepository.insertMiudosLocal(lancamento);

      reply.code(201).send({
        success: true,
        data: result,
        message: 'Miudos criado com sucesso',
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao criar miudos');
      throw error;
    }
  });

  // ===========================================
  // LISTAR DESOSSA PENDENTES DE SYNC
  // ===========================================
  app.get('/data/desossa/pendentes/sync', {
    schema: {
      tags: ['Desossa'],
      summary: 'Listar desossa pendentes de sincronismo',
      description: 'Retorna lançamentos de desossa com STATUS N, prontos para upload.',
      security: [{ apiKey: [] }],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: { $ref: 'DesossaData#' },
            },
            total: { type: 'integer' },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const desossa = desossaMiudosRepository.getDesossaPendentes();
      reply.send({
        success: true,
        data: desossa,
        total: desossa.length,
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar desossa pendentes');
      throw error;
    }
  });

  // ===========================================
  // LISTAR MIUDOS PENDENTES DE SYNC
  // ===========================================
  app.get('/data/miudos/pendentes/sync', {
    schema: {
      tags: ['Miudos'],
      summary: 'Listar miudos pendentes de sincronismo',
      description: 'Retorna lançamentos de miudos com STATUS N, prontos para upload.',
      security: [{ apiKey: [] }],
      response: {
        200: {
          type: 'object',
          properties: {
            success: { type: 'boolean' },
            data: {
              type: 'array',
              items: { $ref: 'MiudosData#' },
            },
            total: { type: 'integer' },
          },
        },
      },
    },
  }, async (request, reply) => {
    try {
      const miudos = desossaMiudosRepository.getMiudosPendentes();
      reply.send({
        success: true,
        data: miudos,
        total: miudos.length,
      });
    } catch (error) {
      logger.error({ err: error }, 'Erro ao listar miudos pendentes');
      throw error;
    }
  });
}

export default desossaMiudosRoutes;