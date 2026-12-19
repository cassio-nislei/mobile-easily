/**
 * Cliente HTTP tipado para comunicação com o backend EasyAPI.
 * - Base URL dinâmica (configServidor.url)
 * - Header X-API-Key (configServidor.token)
 * - Retry/timeout configuráveis
 * - Erros tipados com Zod
 * - Compatível com Web (fetch) e React Native (expo-fetch ou fetch polyfill)
 *
 * Porta RN (3 patches de runtime, resto idêntico ao web):
 * 1. AbortSignal.timeout() não existe no Hermes — substituído por
 *    AbortController + setTimeout + clearTimeout.
 * 2. DOMException não é global no Hermes — detecção de abort via
 *    error.name === 'AbortError'.
 * 3. RN lança TypeError('Network request failed') — o teste de
 *    error.message.includes('fetch') foi ampliado para /network|fetch/i.
 */

import { carregarConfigServidor } from '../db/repositorios/configuracoes';
import { z } from 'zod';

// ===========================================
// TIPOS E ERROS
// ===========================================

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, string[]>
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static fromResponse(status: number, data: unknown): ApiError {
    const parsed = ApiErrorResponseSchema.safeParse(data);
    if (parsed.success) {
      return new ApiError(status, parsed.data.error.code, parsed.data.error.message, parsed.data.error.details);
    }
    return new ApiError(status, 'UNKNOWN_ERROR', `Erro HTTP ${status}`);
  }

  static network(message: string): ApiError {
    return new ApiError(0, 'NETWORK_ERROR', message);
  }

  static timeout(): ApiError {
    return new ApiError(0, 'TIMEOUT', 'Tempo limite excedido');
  }
}

// Schema de resposta de erro do backend
const ApiErrorResponseSchema = z.object({
  success: z.literal(false),
  error: z.object({
    message: z.string(),
    code: z.string(),
    details: z.record(z.array(z.string())).optional(),
  }),
  timestamp: z.string(),
});

// Schema genérico de sucesso
export const ApiSuccessSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.literal(true),
    data: dataSchema,
    message: z.string().optional(),
    timestamp: z.string().optional(),
  });

// ===========================================
// CONFIGURAÇÃO DO CLIENTE
// ===========================================

export interface RequestOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  retryDelayMs?: number;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const DEFAULT_RETRIES = 2;
const DEFAULT_RETRY_DELAY_MS = 1_000;

// ===========================================
// FUNÇÕES AUXILIARES
// ===========================================

function getBaseUrl(): string {
  const config = carregarConfigServidor();
  const url = config.url?.trim().replace(/\/$/, '') || '';
  if (!url) {
    throw new ApiError(0, 'NO_BASE_URL', 'URL do servidor não configurada. Acesse Config. Servidor.');
  }
  return url;
}

function getApiKey(): string {
  const config = carregarConfigServidor();
  return config.token?.trim() || '';
}

function buildHeaders(customHeaders?: HeadersInit, hasBody = false): Headers {
  const headers = new Headers(customHeaders);
  // Fastify responde 400 ("Body cannot be empty when content-type is set")
  // quando o Content-Type é enviado sem corpo — isso quebrava TODOS os GETs
  // da sincronização. Só defina quando há corpo de fato.
  if (hasBody) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('Accept', 'application/json');

  const apiKey = getApiKey();
  if (apiKey) {
    headers.set('X-API-Key', apiKey);
    headers.set('Authorization', `Bearer ${apiKey}`);
  }
  return headers;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ===========================================
// CLIENTE PRINCIPAL
// ===========================================

export async function apiRequest<T>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    retries = DEFAULT_RETRIES,
    retryDelayMs = DEFAULT_RETRY_DELAY_MS,
    headers,
    ...fetchOptions
  } = options;

  const baseUrl = getBaseUrl();
  const url = `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
  const hasBody = fetchOptions.body !== undefined && fetchOptions.body !== null && fetchOptions.body !== '';
  const requestHeaders = buildHeaders(headers, hasBody);

  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...fetchOptions,
        headers: requestHeaders,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      const contentType = response.headers.get('content-type');
      const isJson = contentType?.includes('application/json');
      const data = isJson ? await response.json() : await response.text();

      if (!response.ok) {
        throw ApiError.fromResponse(response.status, data);
      }

      return data as T;
    } catch (error) {
      clearTimeout(timeoutId);

      if (error instanceof ApiError) {
        // Erros 4xx não retentam (exceto 429)
        if (error.status >= 400 && error.status < 500 && error.status !== 429) {
          throw error;
        }
        // 5xx e 429 retentam
        lastError = error;
      } else if ((error as { name?: string })?.name === 'AbortError') {
        // Patch RN 2: Hermes não tem DOMException global — o abort do
        // fetch superfícia como erro com name 'AbortError'.
        lastError = ApiError.timeout();
      } else if (error instanceof TypeError && /network|fetch/i.test(error.message)) {
        // Patch RN 3: RN lança TypeError('Network request failed').
        lastError = ApiError.network('Falha de rede. Verifique conexão e URL do servidor.');
      } else {
        lastError = error instanceof Error ? error : new Error(String(error));
      }

      // Última tentativa? Lança o erro
      if (attempt === retries) {
        throw lastError;
      }

      // Backoff exponencial
      await sleep(retryDelayMs * Math.pow(2, attempt));
    }
  }

  throw lastError || new ApiError(0, 'UNKNOWN', 'Erro desconhecido');
}

// Métodos de conveniência
export const api = {
  get: <T>(endpoint: string, options?: RequestOptions) =>
    apiRequest<T>(endpoint, { ...options, method: 'GET' }),

  post: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(endpoint, {
      ...options,
      method: 'POST',
      body: body === undefined || body === null ? undefined : JSON.stringify(body),
    }),

  put: <T>(endpoint: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(endpoint, {
      ...options,
      method: 'PUT',
      body: body === undefined || body === null ? undefined : JSON.stringify(body),
    }),

  delete: <T>(endpoint: string, options?: RequestOptions) =>
    apiRequest<T>(endpoint, { ...options, method: 'DELETE' }),
};

// ===========================================
// HEALTH CHECK (sem auth)
// ===========================================

export async function healthCheck(configAtual = carregarConfigServidor()): Promise<{ success: boolean; firebird: boolean; sqlite: boolean }> {
  const config = configAtual;
  const url = config.url?.trim().replace(/\/$/, '');
  if (!url) throw ApiError.network('URL não configurada');

  // Patch RN 1: AbortSignal.timeout() não existe no Hermes.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(`${url}/health`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) throw ApiError.fromResponse(response.status, await response.json());
    return response.json();
  } finally {
    clearTimeout(timeoutId);
  }
}

// ===========================================
// TESTE DE CONEXÃO (para ConfigServidorScreen)
// ===========================================

export async function testConnection(configAtual = carregarConfigServidor()): Promise<{ success: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await healthCheck(configAtual);
    return { success: true, latencyMs: Date.now() - start };
  } catch (error) {
    return {
      success: false,
      latencyMs: Date.now() - start,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
