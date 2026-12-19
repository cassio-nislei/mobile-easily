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
  last_desossa_sync: z.string().nullable(),
  last_miudos_sync: z.string().nullable(),
  total_pedidos: z.number().int(),
  total_itens: z.number().int(),
  total_clientes: z.number().int(),
  total_produtos: z.number().int(),
  total_desossa: z.number().int().default(0),
  total_miudos: z.number().int().default(0),
  server_time: z.string(),
});

/**
 * Estoque (C000100) - apenas produtos com USA_BALANCA = 1
 * 
 * O backend já filtra por USA_BALANCA = 1 no sincronismo Firebird→SQLite.
 * O mobile deve usar TODOS os dados recebidos do backend para este relatório.
 */
export async function listarEstoque(
  page = 1,
  limit = 100,
): Promise<{ success: boolean; data: EstoqueItem[]; pagination: { page: number; limit: number; total: number; pages: number } }> {
  const response = await api.get<{ success: boolean; data: EstoqueItem[]; pagination: { page: number; limit: number; total: number; pages: number } }>(
    `/api/data/estoque?page=${page}&limit=${limit}`,
  );
  return response;
}

/**
 * Busca saldo de estoque de um produto específico
 */
export async function buscarEstoqueProduto(
  codproduto: number,
): Promise<{ success: boolean; data: EstoqueItem | null }> {
  const response = await api.get<{ success: boolean; data: EstoqueItem[] }>(
    `/api/data/estoque?codproduto=${codproduto}&limit=1`,
  );
  return {
    success: true,
    data: response.data?.[0] ?? null,
  };
}

// ===========================================
// TIPOS E INTERFACES
// ===========================================

export interface EstoqueItem {
  codproduto: number;
  codfilial: string;
  saldo_atual: number;
  saldo_reservado?: number;
  saldo_disponivel?: number;
  updated_at?: string;
}

export interface SyncInfoEstoque {
  last_pedido_sync: string | null;
  last_item_sync: string | null;
  last_cliente_sync: string | null;
  last_produto_sync: string | null;
  total_pedidos: number;
  total_itens: number;
  total_clientes: number;
  total_produtos: number;
  total_estoque: number;
  server_time: string;
}

/**
 * Busca todos os itens de estoque (itera páginas automaticamente)
 * Útil para relatórios ou sync inicial completo
 */
export async function fetchAllEstoque(): Promise<EstoqueItem[]> {
  const all: EstoqueItem[] = [];
  let page = 1;
  const limit = 500;

  while (true) {
    const result = await listarEstoque(page, limit);
    all.push(...result.data);
    if (page >= result.pagination.pages) break;
    page++;
  }
  return all;
}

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

function buildQuery(params: ListParams): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      search.append(key, String(value));
    }
  });
  return search.toString() ? `?${search.toString()}` : '';
}

// ===========================================
// PEDIDOS (c000056)
// ===========================================

// type alias (não interface): exige index signature implícita para ser
// atribuível ao ListParams do buildQuery (TS 6 não aceita interface aqui)
export type ListPedidosParams = {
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

export type ListItensParams = {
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

export type ListClientesParams = {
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

export type ListProdutosParams = {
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

/**
 * Busca produtos por uma lista de códigos (em lotes de 100).
 * Usado no download mobile para buscar produtos dos pedidos + estoque em lote.
 */
export async function fetchProdutosByCodigos(codigos: number[]): Promise<Produto[]> {
  if (!codigos.length) return [];

  const all: Produto[] = [];
  const TAMANHO_LOTE = 100;

  for (let i = 0; i < codigos.length; i += TAMANHO_LOTE) {
    const lote = codigos.slice(i, i + TAMANHO_LOTE);
    const query = `codigos=${lote.join(',')}&limit=500`;
    const response = await api.get<{ success: boolean; data: Produto[]; pagination: Pagination }>(
      `/api/data/produtos?${query}`,
    );
    all.push(...PaginatedResponseSchema(ProdutoSchema).parse(response).data);
  }

  return all;
}
/**
 * SCHEMAS ZOD - DESOSSA E MIÚDOS
 * ===========================================
 */

const DesossaSchema = z.object({
  codigo: z.number().int().optional(),
  dataAtual: z.string().nullable(),
  dataEmissao: z.string().nullable(),
  codigoProduto: z.string().nullable(),
  turno: z.number().int().default(1),
  qtdePc: z.number().int().default(0),
  qtdeKg: z.number().nullable(),
  qtdeCx: z.number().int().default(1),
  lancamento: z.string().default('M'),
  hora: z.string().nullable(),
  gtinFrigo: z.string().nullable(),
  usuario: z.string().nullable(),
  status: z.string().default('N'),
  tipo: z.number().int().default(1),
  codProduto: z.number().int().nullable(),
  marca: z.string().default('1'),
  lote: z.string().default('0'),
  estoque: z.number().int().default(0),
  dataAlterou: z.string().nullable(),
  horaAlterou: z.string().nullable(),
  qtdeKgAnt: z.number().nullable(),
  conciliado: z.number().int().default(0),
  unitario: z.number().nullable(),
  valor: z.number().nullable(),
  unidNeg: z.string().default('000001'),
});

const MiudosSchema = z.object({
  codigo: z.number().int().optional(),
  dataAtual: z.string().nullable(),
  dataEmissao: z.string().nullable(),
  codigoProduto: z.string().nullable(),
  turno: z.number().int().default(1),
  qtdePc: z.number().int().default(0),
  qtdeKg: z.number().nullable(),
  qtdeCx: z.number().int().default(1),
  lancamento: z.string().default('M'),
  hora: z.string().nullable(),
  gtinFrigo: z.string().nullable(),
  usuario: z.string().nullable(),
  status: z.string().default('N'),
  tipo: z.number().int().default(1),
  codProduto: z.number().int().nullable(),
  marca: z.string().default('1'),
  lote: z.string().default('0'),
  estoque: z.number().int().default(0),
  dataAlterou: z.string().nullable(),
  horaAlterou: z.string().nullable(),
  qtdeKgAnt: z.number().nullable(),
  codContrato: z.number().int().nullable(),
  conciliado: z.number().int().default(0),
  unitario: z.number().nullable(),
  valor: z.number().nullable(),
  unidNeg: z.string().default('000001'),
});

const StatusCountSchema = z.object({
  status: z.string(),
  total: z.number().int(),
});

// Type exports right after schemas
export type Desossa = z.infer<typeof DesossaSchema>;
export type Miudos = z.infer<typeof MiudosSchema>;
export type StatusCount = z.infer<typeof StatusCountSchema>;

/**
 * Parâmetros de listagem de desossa/miúdos.
 *
 * Os nomes são os da query string do backend (`/api/data/desossa`), em
 * minúsculas — buildQuery() envia a chave como veio.
 */
export type ListDesossaParams = {
  page?: number;
  limit?: number;
  codigoproduto?: string;
  status?: string;
  marca?: string;
  /** Data inicial de emissão (YYYY-MM-DD). */
  dtinicio?: string;
  /** Data final de emissão (YYYY-MM-DD). */
  dtfim?: string;
  order_by?: 'CODIGO' | 'DATAEMISSAO' | 'DATAATUAL' | 'CODIGOPRODUTO';
  order_dir?: 'ASC' | 'DESC';
};

export type ListMiudosParams = {
  page?: number;
  limit?: number;
  codigoproduto?: string;
  status?: string;
  marca?: string;
  /** Data inicial de emissão (YYYY-MM-DD). */
  dtinicio?: string;
  /** Data final de emissão (YYYY-MM-DD). */
  dtfim?: string;
  order_by?: 'CODIGO' | 'DATAEMISSAO' | 'DATAATUAL' | 'CODIGOPRODUTO';
  order_dir?: 'ASC' | 'DESC';
  codcontrato?: number;
};

// ===========================================
// API CLIENT FUNCTIONS - DESOSSA
// ===========================================

/**
 * Monta a querystring de listagem de desossa/miúdos.
 *
 * Os parâmetros já usam os nomes lidos pelo backend (`codigoproduto`,
 * `dtinicio`, `dtfim`, `order_by`, `order_dir`) — o Fastify descarta
 * propriedades desconhecidas da querystring, então nomes divergentes
 * fariam o filtro de data/produto ser ignorado silenciosamente.
 */
function buildQueryDesossa(params: ListDesossaParams | ListMiudosParams): string {
  return buildQuery(params);
}

/**
 * Lista desossa com paginação e filtros
 * GET /api/data/desossa
 */
export async function listDesossa(params: ListDesossaParams = {}): Promise<{ success: boolean; data: Desossa[]; pagination: Pagination }> {
  const query = buildQueryDesossa(params);
  const response = await api.get<{ success: boolean; data: Desossa[]; pagination: Pagination }>(
    `/api/data/desossa${query}`
  );
  return response as { success: boolean; data: Desossa[]; pagination: Pagination };
}

/**
 * Busca desossa por CODIGO
 * GET /api/data/desossa/:codigo
 */
export async function getDesossaByCodigo(codigo: number): Promise<Desossa> {
  const response = await api.get<{ success: boolean; data: Desossa }>(
    `/api/data/desossa/${codigo}`
  );
  return DesossaSchema.parse(response.data);
}

/**
 * Transforma campos camelCase para UPPERCASE (formato esperado pelo backend Firebird)
 * Omite valores null/undefined para campos opcionais
 */
function toUpperCaseFields(data: Record<string, unknown>): Record<string, unknown> {
  const mapping: Record<string, string> = {
    dataAtual: 'DATAATUAL',
    dataEmissao: 'DATAEMISSAO',
    codigoProduto: 'CODIGOPRODUTO',
    qtdePc: 'QTDEPC',
    qtdeKg: 'QTDEKG',
    qtdeCx: 'QTDECX',
    lancamento: 'LANCAMENTO',
    hora: 'HORA',
    gtinFrigo: 'GTINFRIGO',
    usuario: 'USUARIO',
    codProduto: 'COD_PRODUTO',
    marca: 'MARCA',
    lote: 'LOTE',
    estoque: 'ESTOQUE',
    dataAlterou: 'DATAALTEROU',
    horaAlterou: 'HORAALTEROU',
    qtdeKgAnt: 'QTDEKG_ANT',
    conciliado: 'CONCILIADO',
    unitario: 'UNITARIO',
    valor: 'VALOR',
    unidNeg: 'UNIDNEG',
    turno: 'TURNO',
    codContrato: 'CODCONTRATO',
    codigo: 'CODIGO',
    status: 'STATUS',
    tipo: 'TIPO',
  };
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value === null || value === undefined) continue;
    const upperKey = mapping[key] ?? key.toUpperCase();
    result[upperKey] = value;
  }
  return result;
}

/**
 * Cria novo lançamento de desossa
 * POST /api/data/desossa
 */
export async function createDesossa(data: Desossa): Promise<Desossa> {
  const response = await api.post<{ success: boolean; data: Desossa }>(
    `/api/data/desossa`,
    toUpperCaseFields(data)
  );
  return response.data;
}

/**
 * Lista desossa pendentes de sincronismo
 * GET /api/data/desossa/pendentes/sync
 */
export async function getDesossaPendentes(): Promise<Desossa[]> {
  const response = await api.get<{ success: boolean; data: Desossa[] }>(
    `/api/data/desossa/pendentes/sync`
  );
  return response.data;
}

/**
 * Contagem de desossa por STATUS
 * GET /api/data/desossa/meta/status-count
 */
export async function getDesossaStatusCount(): Promise<StatusCount[]> {
  const response = await api.get<{ success: boolean; data: StatusCount[] }>(
    `/api/data/desossa/meta/status-count`
  );
  return response.data;
}

// ===========================================
// API CLIENT FUNCTIONS - MIÚDOS
// ===========================================

/**
 * Lista miudos com paginação e filtros
 * GET /api/data/miudos
 */
export async function listMiudos(params: ListMiudosParams = {}): Promise<{ success: boolean; data: Miudos[]; pagination: Pagination }> {
  const query = buildQueryDesossa(params);
  const response = await api.get<{ success: boolean; data: Miudos[]; pagination: Pagination }>(
    `/api/data/miudos${query}`
  );
  return response as { success: boolean; data: Miudos[]; pagination: Pagination };
}

/**
 * Busca miudos por CODIGO
 * GET /api/data/miudos/:codigo
 */
export async function getMiudosByCodigo(codigo: number): Promise<Miudos> {
  const response = await api.get<{ success: boolean; data: Miudos }>(
    `/api/data/miudos/${codigo}`
  );
  return MiudosSchema.parse(response.data);
}

/**
 * Cria novo lançamento de miudos
 * POST /api/data/miudos
 */
export async function createMiudos(data: Miudos): Promise<Miudos> {
  const response = await api.post<{ success: boolean; data: Miudos }>(
    `/api/data/miudos`,
    toUpperCaseFields(data)
  );
  return response.data;
}

/**
 * Lista miudos pendentes de sincronismo
 * GET /api/data/miudos/pendentes/sync
 */
export async function getMiudosPendentes(): Promise<Miudos[]> {
  const response = await api.get<{ success: boolean; data: Miudos[] }>(
    `/api/data/miudos/pendentes/sync`
  );
  return response.data;
}

/**
 * Contagem de miudos por STATUS
 * GET /api/data/miudos/meta/status-count
 */
export async function getMiudosStatusCount(): Promise<StatusCount[]> {
  const response = await api.get<{ success: boolean; data: StatusCount[] }>(
    `/api/data/miudos/meta/status-count`
  );
  return response.data;
}
