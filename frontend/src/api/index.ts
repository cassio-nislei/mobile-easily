/**
 * Barrel export para a camada de API.
 * Reutilizável no frontend web (Vite) e no React Native (Expo).
 */
export { api, ApiError, apiRequest, healthCheck, testConnection } from './client';
export type { RequestOptions } from './client';
export * from './syncApi';
export * as dataApi from './dataApi';
export * as embarqueApi from './embarqueApi';