/**
 * API de Dados para Mobile - Endpoints /api/data/*
 * Consumo de dados sincronizados (pedidos, itens, clientes, produtos)
 * Suporta paginação, filtros e delta sync via since_sync
 */

import { api } from './client';
import { z } from 'zod';

// ===========================================
// SCHEMAS ZOD
// ===========================================

const PedidoSchema = z.object({
  numpedido: z.number().int(),
  codcliente: z.number().int().nullable(),
  dtpedido: z.string().nullable(),
  dtentrega: z.string().nullable(),
  status: z.string().nullable(),
  valor_total: z.number().nullable(),
  observacao: z.string().nullable(),
  DT_SINC_REC: z.string().nullable(),
  DT_SINC_ENV: z.string().nullable(),
  created_at: z.string().nullable(),
  updated_at: z.string().nullable(),
});

const ItemSchema = z.object({
  numpedido: z.number().int(),
  item: z.number().int(),
  codproduto: z.number().int().nullable(),
  quantidade: z.number().nullable(),
  peso_liquido: z.number().nullable(),
  peso_bruto: z.number().nullable(),
  valor_unitario: z.number().nullable(),
  valor_total: z.number().nullable(),
});

const ClienteSchema = z.object({
  codcliente: z.number().int(),
  razao_social: z.string().nullable(),
  nome_fantasia: z.string().nullable(),
  cnpj_cpf: z.string().nullable(),
  endereco: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().nullable(),
  telefone: z.string().nullable(),
  email: z.string().nullable(),
  ativo: z.string().nullable(),
});

const ProdutoSchema = z.object({
  codproduto: z.number().int(),
  descricao: z.string().nullable(),
  unidade: z.string().nullable(),
  ncm: z.string().nullable(),
  cest: z.string().nullable(),
  peso_liquido: z.number().nullable(),
  peso_bruto: z.number().nullable(),
  ativo: z.string().nullable(),
});

const PaginationSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  pages: z.number().int(),
});

const PaginatedResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    success: z.boolean(),
    data: z.array(itemSchema),
    pagination: PaginationSchema,
  });

const PedidoCompletoSchema = z.object({
  pedido: PedidoSchema,
  itens: z.array(ItemSchema),
  cliente: ClienteSchema.nullable(),
});

const SyncInfoSchema = z.object({
  last_pedido_sync: z.string().nullable(),
  last_item_sync: z.string().nullable(),
  last_cliente_sync: z.string().nullable(),
  last_produto_sync: z.string().nullable(),
  total_pedidos: z.number().int(),
  total_itens: z.number().int(),
  total_clientes: z.number().int(),
  total_produtos: z.number().int(),
  server_time: z.string(),
});

// ===========================================
// TIPOS TYPESCRIPT
// ===========================================

export type Pedido = z.infer<typeof PedidoSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type Cliente = z.infer<typeof ClienteSchema>;
export type Produto = z.infer<typeof ProdutoSchema>;
export type Pagination = z.infer<typeof PaginationSchema>;
export type PaginatedResponse<T> = { success: boolean; data: T[]; pagination: Pagination };
export type PedidoCompleto = z.infer<typeof PedidoCompletoSchema>;
export type SyncInfo = z.infer<typeof SyncInfoSchema>;

interface ListParams {
  page?: number;
  limit?: number;
  [key: string]: unknown;
}

function buildQuery(params: object): string {
  const search = new URLSearchParams();
  Object.entries(params as Record<string, unknown>).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.append(key, String(value));
    }
  });
  return search.toString() ? `?${search.toString()}` : '';
}

// ===========================================
// PEDIDOS (c000056)
// ===========================================

export interface ListPedidosParams {
  page?: number;
  limit?: number;
  codcliente?: number;
  dtinicio?: string; // YYYY-MM-DD
  dtfim?: string; // YYYY-MM-DD
  status?: string;
  since_sync?: string; // ISO datetime para delta sync
  order_by?: 'numpedido' | 'dtpedido' | 'DT_SINC_REC';
  order_dir?: 'ASC' | 'DESC';
}

/**
 * Lista pedidos sincronizados com paginação e filtros
 * GET /api/data/pedidos
 */
export async function listPedidos(params: ListPedidosParams = {}): Promise<PaginatedResponse<Pedido>> {
  const query = buildQuery(params);
  const response = await api.get<PaginatedResponse<Pedido>>(`/api/data/pedidos${query}`);
  return PaginatedResponseSchema(PedidoSchema).parse(response);
}

/**
 * Busca um pedido completo com itens e cliente
 * GET /api/data/pedidos/:numpedido/completo
 */
export async function getPedidoCompleto(numpedido: number): Promise<PedidoCompleto> {
  const response = await api.get<{ success: boolean; data: PedidoCompleto }>(
    `/api/data/pedidos/${numpedido}/completo`
  );
  return PedidoCompletoSchema.parse(response.data);
}

// ===========================================
// ITENS DE PEDIDO (c000057)
// ===========================================

export interface ListItensParams {
  page?: number;
  limit?: number;
  numpedido?: number;
  codproduto?: number;
  since_sync?: string; // ISO datetime para delta sync via join com pedidos
}

/**
 * Lista itens de pedidos sincronizados
 * GET /api/data/itens
 */
export async function listItens(params: ListItensParams = {}): Promise<PaginatedResponse<Item>> {
  const query = buildQuery(params);
  const response = await api.get<PaginatedResponse<Item>>(`/api/data/itens${query}`);
  return PaginatedResponseSchema(ItemSchema).parse(response);
}

// ===========================================
// CLIENTES (c000007)
// ===========================================

export interface ListClientesParams {
  page?: number;
  limit?: number;
  ativo?: 'S' | 'N';
  busca?: string; // razão social, fantasia ou CNPJ
  codcliente?: number;
}

/**
 * Lista clientes sincronizados
 * GET /api/data/clientes
 */
export async function listClientes(params: ListClientesParams = {}): Promise<PaginatedResponse<Cliente>> {
  const query = buildQuery(params);
  const response = await api.get<PaginatedResponse<Cliente>>(`/api/data/clientes${query}`);
  return PaginatedResponseSchema(ClienteSchema).parse(response);
}

// ===========================================
// PRODUTOS (c000025)
// ===========================================

export interface ListProdutosParams {
  page?: number;
  limit?: number;
  ativo?: 'S' | 'N';
  busca?: string; // descrição, NCM ou CEST
  codproduto?: number;
}

/**
 * Lista produtos sincronizados
 * GET /api/data/produtos
 */
export async function listProdutos(params: ListProdutosParams = {}): Promise<PaginatedResponse<Produto>> {
  const query = buildQuery(params);
  const response = await api.get<PaginatedResponse<Produto>>(`/api/data/produtos${query}`);
  return PaginatedResponseSchema(ProdutoSchema).parse(response);
}

// ===========================================
// SYNC INFO (Delta Sync)
// ===========================================

/**
 * Informações para sincronismo delta
 * GET /api/data/sync-info
 */
export async function getSyncInfo(): Promise<SyncInfo> {
  const response = await api.get<{ success: boolean; data: SyncInfo }>('/api/data/sync-info');
  return SyncInfoSchema.parse(response.data);
}

// ===========================================
// HELPERS DE ALTO NÍVEL
// ===========================================

/**
 * Busca todos os pedidos (itera páginas automaticamente)
 * Útil para relatórios ou sync inicial completo
 */
export async function fetchAllPedidos(params: Omit<ListPedidosParams, 'page' | 'limit'> = {}): Promise<Pedido[]> {
  const all: Pedido[] = [];
  let page = 1;
  const limit = 500;

  while (true) {
    const result = await listPedidos({ ...params, page, limit });
    all.push(...result.data);
    if (page >= result.pagination.pages) break;
    page++;
  }
  return all;
}

/**
 * Busca todos os itens de um pedido específico
 */
export async function fetchItensByPedido(numpedido: number): Promise<Item[]> {
  const all: Item[] = [];
  let page = 1;
  const limit = 500;

  while (true) {
    const result = await listItens({ numpedido, page, limit });
    all.push(...result.data);
    if (page >= result.pagination.pages) break;
    page++;
  }
  return all;
}

/**
 * Busca cliente por código
 */
export async function findClienteByCodigo(codcliente: number): Promise<Cliente | null> {
  const result = await listClientes({ codcliente, limit: 1 });
  return result.data[0] ?? null;
}

/**
 * Busca produto por código
 */
export async function findProdutoByCodigo(codproduto: number): Promise<Produto | null> {
  const result = await listProdutos({ codproduto, limit: 1 });
  return result.data[0] ?? null;
}

/**
 * Busca produto por código de barras (descrição/NCM/CEST)
 */
export async function findProdutoByBarra(busca: string): Promise<Produto[]> {
  const result = await listProdutos({ busca, limit: 10 });
  return result.data;
}