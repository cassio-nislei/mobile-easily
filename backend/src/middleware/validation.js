import { z } from 'zod';
import { env } from '../config/env.js';

/**
 * Schemas de validação Zod
 */

// Schema para criar embarque
export const createEmbarqueSchema = z.object({
  dtembarque: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve ser YYYY-MM-DD'),
  codcliente: z.number().int().positive('Código do cliente deve ser positivo'),
  placa_veiculo: z.string().max(10).optional(),
  motorista: z.string().max(100).optional(),
  observacao: z.string().optional(),
});

// Schema para criar caixa de embarque
export const createCaixaSchema = z.object({
  numembarque: z.number().int().positive(),
  item: z.number().int().positive(),
  codproduto: z.number().int().positive(),
  quantidade: z.number().int().positive().optional(),
  peso_liquido: z.number().optional(),
  peso_bruto: z.number().optional(),
  lote: z.string().max(20).optional(),
  validade: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

// Schema para criar desossa
export const createDesossaSchema = z.object({
  CODIGO: z.number().int().optional(), // Opcional - se não enviado, SQLite gera autoincrement
  DATAATUAL: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'DATAATUAL deve ser YYYY-MM-DD'),
  DATAEMISSAO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'DATAEMISSAO deve ser YYYY-MM-DD'),
  CODIGOPRODUTO: z.string().max(6),
  QTDEPC: z.number().int().min(0).optional(),
  QTDEKG: z.number().min(0).optional(),
  QTDECX: z.number().int().min(0).optional(),
  LANCAMENTO: z.string().max(1).optional(),
  HORA: z.string().optional(),
  GTINFRIGO: z.string().max(40).optional(),
  USUARIO: z.string().max(30).optional(),
  COD_PRODUTO: z.number().int().optional(),
  MARCA: z.string().max(1).optional(),
  LOTE: z.string().max(20).optional(),
  ESTOQUE: z.number().int().optional(),
  DATAALTEROU: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  HORAALTEROU: z.string().optional(),
  QTDEKG_ANT: z.number().optional(),
  CONCILIADO: z.number().int().min(0).optional(),
  UNITARIO: z.number().optional(),
  VALOR: z.number().optional(),
  UNIDNEG: z.string().max(10).optional(),
});

// Schema para criar miudos
export const createMiudosSchema = z.object({
  CODIGO: z.number().int().optional(), // Opcional - se não enviado, SQLite gera autoincrement
  DATAATUAL: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'DATAATUAL deve ser YYYY-MM-DD'),
  DATAEMISSAO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'DATAEMISSAO deve ser YYYY-MM-DD'),
  CODIGOPRODUTO: z.string().max(6),
  QTDEPC: z.number().int().min(0).optional(),
  QTDEKG: z.number().min(0).optional(),
  QTDECX: z.number().int().min(0).optional(),
  LANCAMENTO: z.string().max(1).optional(),
  HORA: z.string().optional(),
  GTINFRIGO: z.string().max(40).optional(),
  USUARIO: z.string().max(30).optional(),
  COD_PRODUTO: z.number().int().optional(),
  MARCA: z.string().max(1).optional(),
  LOTE: z.string().max(20).optional(),
  ESTOQUE: z.number().int().optional(),
  DATAALTEROU: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  HORAALTEROU: z.string().optional(),
  QTDEKG_ANT: z.number().optional(),
  CODCONTRATO: z.number().int().optional(),
  UNITARIO: z.number().optional(),
  VALOR: z.number().optional(),
  CONCILIADO: z.number().int().min(0).optional(),
  UNIDNEG: z.string().max(10).optional(),
});

// Schema para query params de auditoria
export const auditQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

// Limite por requisição para preservar o tempo de lock do SQLite e manter
// respostas itemizadas manejáveis para o cliente mobile.
export const MOBILE_SYNC_MAX_OPERATIONS = 500;

export const mobileSyncOperationSchema = z.object({
  operationId: z.string().trim().min(1).max(200),
  // `pesagem` permanece como alias de compatibilidade; o contrato canônico é
  // o nome da tabela ERP que receberá o snapshot.
  entity: z.enum(['embarque', 'embarquecx', 'desossa', 'miudos', 'pesagem']).transform((value) => value === 'pesagem' ? 'embarque' : value),
  sourceCodigo: z.union([
    z.string().trim().min(1).max(100),
    z.number().int(),
    z.null(),
  ]).transform((value) => value === null ? null : String(value)),
  createdAt: z.string().datetime({ offset: true }),
  // O conversor Firebird aplica a allowlist e valida tipos/limites das colunas.
  payload: z.record(z.unknown()),
}).strict();

export const mobileSyncBatchSchema = z.object({
  schemaVersion: z.literal(1),
  deviceId: z.string().trim().min(1).max(128),
  operations: z.array(mobileSyncOperationSchema)
    .min(1, 'O lote deve conter ao menos uma operação')
    .max(MOBILE_SYNC_MAX_OPERATIONS, `O lote pode conter no máximo ${MOBILE_SYNC_MAX_OPERATIONS} operações`),
}).strict();

/**
 * Middleware de validação genérico
 */
export function validate(schema, source = 'body') {
  return async (request, reply) => {
    try {
      const data = source === 'body' ? request.body : request.query;
      const result = schema.safeParse(data);

      if (!result.success) {
        reply.code(400).send({
          success: false,
          error: {
            message: 'Dados de entrada inválidos',
            code: 'VALIDATION_ERROR',
            details: result.error.flatten().fieldErrors,
          },
          timestamp: new Date().toISOString(),
        });
        return false;
      }

      // Substitui dados validados
      if (source === 'body') {
        request.body = result.data;
      } else {
        request.query = result.data;
      }

      return true;
    } catch (error) {
      reply.code(500).send({
        success: false,
        error: {
          message: 'Erro na validação',
          code: 'VALIDATION_ERROR',
        },
        timestamp: new Date().toISOString(),
      });
      return false;
    }
  };
}

/**
 * Middleware de API Key (opcional)
 */
export async function apiKeyAuth(request, reply) {
  if (!env.apiKey) return true; // Desabilitado se não configurado

  const apiKey = request.headers['x-api-key'] || request.headers['authorization']?.replace('Bearer ', '');

  if (!apiKey || apiKey !== env.apiKey) {
    reply.code(401).send({
      success: false,
      error: {
        message: 'API Key inválida ou ausente',
        code: 'UNAUTHORIZED',
      },
      timestamp: new Date().toISOString(),
    });
    return false;
  }

  return true;
}

export default {
  validate,
  apiKeyAuth,
  createEmbarqueSchema,
  createCaixaSchema,
  createDesossaSchema,
  createMiudosSchema,
  auditQuerySchema,
  mobileSyncOperationSchema,
  mobileSyncBatchSchema,
  MOBILE_SYNC_MAX_OPERATIONS,
};