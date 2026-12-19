/**
 * Tipagem das rotas do React Navigation.
 *
 * Os nomes de rota são exatamente a união `Screen` do types.ts (copiado do
 * web), para que o `mudarTela(tela: Screen, ...)` das telas navegue sem
 * nenhuma conversão.
 */

import type { Screen } from '../types';

export type ParamList = { [K in Screen]: undefined };
