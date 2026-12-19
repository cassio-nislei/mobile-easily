/* config.js — Configuração do cliente dos painéis.
 *
 * No navegador (Vite), API_BASE_URL usa '/api' e o Vite faz proxy para a API em :3333.
 * Em React Native, copie este arquivo e ajuste API_BASE_URL para o endereço do servidor
 * na rede, ex.: 'http://192.168.0.10:3333/api' (ou use a variável VITE_API_BASE_URL).
 */
const env = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {};

/** URL base da API (todas as chamadas usam este prefixo). */
export const API_BASE_URL = env.VITE_API_BASE_URL || '/api';

/** Intervalo de polling do romaneio em tempo real (ms). */
export const POLL_INTERVAL = Number(env.VITE_POLL_INTERVAL || 5000);

/** Tempo máximo de espera (ms) antes de considerar a API fora do ar. */
export const FETCH_TIMEOUT = Number(env.VITE_FETCH_TIMEOUT || 15000);
