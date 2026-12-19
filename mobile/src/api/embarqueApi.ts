/**
 * API de Embarque - Endpoints /api/embarque/*
 * Criação e consulta de embarques/caixas gerados no mobile
 * Mapeamento 1:1 com o backend EasyAPI
 */

import { api, ApiSuccessSchema } from './client';
import { z } from 'zod';

// ===========================================
// SCHEMAS ZOD
// ===========================================

const EmbarqueInputSchema = z.object({
  dtembarque: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve ser YYYY-MM-DD'),
  codcliente: z.number().int().positive(),
  placa_veiculo: z.string().max(10).optional(),
  motorista: z.string().max(100).optional(),
  observacao: z.string().optional(),
});

const CaixaInputSchema = z.object({
  numembarque: z.number().int().positive(),
  item: z.number().int().positive(),
  codproduto: z.number().int().positive(),
  quantidade: z.number().int().positive().optional(),
  peso_liquido: z.number().optional(),
  peso_bruto: z.number().optional(),
  lote: z.string().max(20).optional(),
  validade: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const CaixaSchema = z.object({
  numembarque: z.number().int(),
  item: z.number().int(),
  codproduto: z.number().int(),
  quantidade: z.number().nullable(),
  peso_liquido: z.number().nullable(),
  peso_bruto: z.number().nullable(),
  lote: z.string().nullable(),
  validade: z.string().nullable(),
  status: z.string(),
});

const EmbarqueSchema = z.object({
  numembarque: z.number().int(),
  dtembarque: z.string().nullable(),
  codcliente: z.number().int(),
  placa_veiculo: z.string().nullable(),
  motorista: z.string().nullable(),
  observacao: z.string().nullable(),
  status: z.string(),
  created_at: z.string().nullable(),
  updated_at: z.string().nullable(),
  caixas: z.array(CaixaSchema).optional(),
});

const EmbarqueResponseSchema = z.object({
  success: z.literal(true),
  data: EmbarqueSchema,
  message: z.string().optional(),
});

const PaginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  pages: z.number().int(),
});

const EmbarqueListResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(EmbarqueSchema),
  pagination: PaginationSchema,
});

const PendingSyncResponseSchema = z.object({
  success: z.literal(true),
  data: z.array(EmbarqueSchema),
  total: z.number().int(),
});

// ===========================================
// TIPOS TYPESCRIPT
// ===========================================

export type EmbarqueInput = z.infer<typeof EmbarqueInputSchema>;
export type CaixaInput = z.infer<typeof CaixaInputSchema>;
export type Caixa = z.infer<typeof CaixaSchema>;
export type Embarque = z.infer<typeof EmbarqueSchema>;
export type EmbarqueResponse = z.infer<typeof EmbarqueResponseSchema>;
export type EmbarqueListResponse = z.infer<typeof EmbarqueListResponseSchema>;
export type PendingSyncResponse = z.infer<typeof PendingSyncResponseSchema>;
export type Pagination = z.infer<typeof PaginationSchema>;

// ===========================================
// FUNÇÕES DA API
// ===========================================

/**
 * Cria um novo embarque (status pendente 'N')
 * POST /api/embarque
 */
export async function createEmbarque(dados: EmbarqueInput): Promise<EmbarqueResponse> {
  const response = await api.post<EmbarqueResponse>('/api/embarque', dados);
  return EmbarqueResponseSchema.parse(response);
}

/**
 * Adiciona uma caixa a um embarque existente
 * POST /api/embarque/caixa
 */
export async function addCaixa(dados: CaixaInput): Promise<EmbarqueResponse> {
  const response = await api.post<EmbarqueResponse>('/api/embarque/caixa', dados);
  return EmbarqueResponseSchema.parse(response);
}

/**
 * Obter embarque com todas as caixas
 * GET /api/embarque/:id
 */
export async function getEmbarque(numembarque: number): Promise<Embarque> {
  const response = await api.get<EmbarqueResponse>(`/api/embarque/${numembarque}`);
  return EmbarqueResponseSchema.parse(response).data;
}

/**
 * Listar embarques com paginação e filtros
 * GET /api/embarque
 */
export async function listEmbarques(params: {
  page?: number;
  limit?: number;
  status?: 'N' | 'S';
  codcliente?: number;
  dtinicio?: string; // YYYY-MM-DD
  dtfim?: string; // YYYY-MM-DD
} = {}): Promise<EmbarqueListResponse> {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.append(key, String(value));
    }
  });
  const query = search.toString() ? `?${search.toString()}` : '';
  const response = await api.get<EmbarqueListResponse>(`/api/embarque${query}`);
  return EmbarqueListResponseSchema.parse(response);
}

/**
 * Listar embarques pendentes de sincronismo (status = 'N')
 * GET /api/embarque/pendentes/sync
 */
export async function listPendingSync(): Promise<PendingSyncResponse> {
  const response = await api.get<PendingSyncResponse>('/api/embarque/pendentes/sync');
  return PendingSyncResponseSchema.parse(response);
}

// ===========================================
// HELPERS DE ALTO NÍVEL
// ===========================================

/**
 * Conta embarques pendentes (para badge na UI)
 */
export async function countPendingEmbarques(): Promise<number> {
  try {
    const result = await listPendingSync();
    return result.total;
  } catch {
    return 0;
  }
}

/**
 * Busca embarque por número com tratamento de erro
 */
export async function findEmbarque(numembarque: number): Promise<Embarque | null> {
  try {
    return await getEmbarque(numembarque);
  } catch {
    return null;
  }
}

/**
 * Lista embarques de um cliente específico (útil para relatórios)
 */
export async function listEmbarquesByCliente(codcliente: number): Promise<Embarque[]> {
  const result = await listEmbarques({ codcliente, limit: 100 });
  return result.data;
}

/**
 * Soma peso total dos embarques pendentes de um cliente
 */
export async function sumPendingKgByCliente(codcliente: number): Promise<number> {
  const result = await listEmbarques({ codcliente, status: 'N', limit: 100 });
  return result.data.reduce((sum, e) => {
    const kg = e.caixas?.reduce((s, c) => s + (c.peso_liquido ?? 0), 0) ?? 0;
    return sum + kg;
  }, 0);
}