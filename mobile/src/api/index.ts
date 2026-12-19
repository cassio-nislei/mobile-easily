/**
 * Barrel export para a camada de API.
 * Reutilizável no frontend web (Vite) e no React Native (Expo).
 *
 * Porta RN (2 diferenças do web, forçadas pelo TS 6 — o Vite não faz
 * typecheck, então o web nunca viu):
 * 1. `export *` de dataApi/embarqueApi colidia com syncApi (SyncInfo,
 *    getSyncInfo) e entre si (Pagination) — nomes ambíguos viram ERRO no
 *    TS 6. Resolvido com re-export de namespace (`export * as`).
 * 2. O RelatoriosScreen web importa `{ dataApi, embarqueApi }` daqui, mas
 *    o barrel nunca exportou esses nomes (bug latente no web) — os
 *    namespaces agora existem de fato.
 */
export { api, ApiError, apiRequest, healthCheck, testConnection } from './client';
export type { RequestOptions } from './client';
export * from './syncApi';
export * as dataApi from './dataApi';
export * as embarqueApi from './embarqueApi';
