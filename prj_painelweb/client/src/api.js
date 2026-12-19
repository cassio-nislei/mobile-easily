/* api.js — Cliente HTTP para a API dos painéis.
 *
 * Este módulo usa apenas `fetch` (disponível no navegador e no React Native)
 * e uma base URL configurável (src/config.js), de modo que o mesmo arquivo pode
 * ser reaproveitado em um app React Native apontando para o servidor na rede.
 */
import { API_BASE_URL, FETCH_TIMEOUT } from './config';

/** Monta query string ignorando parâmetros vazios. */
function qs(params) {
  const p = Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (!p.length) return '';
  return '?' + p.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

async function get(path, params) {
  const url = API_BASE_URL + path + qs(params);
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), FETCH_TIMEOUT) : null;
  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) throw new Error(`Erro ${res.status} em ${path}`);
    return res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export const api = {
  health: () => get('/health'),

  // Dashboard principal (réplica do Dashboard 5 do Delphi)
  resumo: (dataIni, dataFim) => get('/resumo', { dataIni, dataFim }),
  movimento: (dataIni, dataFim) => get('/movimento', { dataIni, dataFim }),
  vendasMesAtual: (dataIni, dataFim) => get('/vendas/mes-atual', { dataIni, dataFim }),
  vendasMesAnterior: (dataIni, dataFim) => get('/vendas/mes-anterior', { dataIni, dataFim }),
  vendas12Meses: () => get('/vendas/12meses'),
  comprasVendasAno: () => get('/compras-vendas/ano'),

  // Vendas — painel de vendas (resumo, vendedores, top clientes)
  vendasResumo: (dataIni, dataFim) => get('/vendas/resumo', { dataIni, dataFim }),
  vendasVendedores: (dataIni, dataFim) => get('/vendas/vendedores', { dataIni, dataFim }),
  vendasClientes: (dataIni, dataFim) => get('/vendas/clientes', { dataIni, dataFim }),

  // Contas a pagar / receber
  contasPagar: () => get('/contas/pagar'),
  contasReceber: () => get('/contas/receber'),
  contasPagarSerie: () => get('/contas/pagar/serie'),
  contasReceberSerie: () => get('/contas/receber/serie'),

  // Estoque
  estoqueGrupos: () => get('/estoque/grupos'),
  estoqueGrupo: (grupo) => get(`/estoque/grupo/${encodeURIComponent(grupo)}`),
  estoqueCarcacas: () => get('/estoque/carcacas'),
  estoqueMiudos: () => get('/estoque/miudos'),
  producaoDesossa: () => get('/producao/desossa'),

  // DRE (Demonstrativo de Resultados)
  dre: (dataIni, dataFim) => get('/dre', { dataIni, dataFim }),
  dreConta: (conta, dataIni, dataFim) => get(`/dre/conta/${encodeURIComponent(conta)}`, { dataIni, dataFim }),

  // Romaneio (tempo real)
  romaneio: (data) => get('/romaneio', { data }),
  romaneioRealtime: () => get('/romaneio/real-time'),

  // Rendimento de abate
  rendimentoDiario: (data) => get('/rendimento/diario', { data }),
  rendimentoContrato: (codcont) => get('/rendimento/contrato', { codcont }),
  rendimentoParametros: () => get('/rendimento/parametros'),

  // Registros de atividades (tabela do Dashboard 1/5)
  atividades: (dataIni, dataFim) => get('/dashboard/atividades', { dataIni, dataFim }),

  /* ---------- Endpoints consolidados (mobile) ----------
   * Cada tela em uma única chamada — recomendados para o app React Native
   * (menos round-trips, forma estável). Também usados pelas páginas web.
   */
  dashboardPrincipal: (dataIni, dataFim) => get('/dashboard/principal', { dataIni, dataFim }),
  dashboardContas: () => get('/dashboard/contas'),
  dashboardEstoque: () => get('/dashboard/estoque'),
  dashboardRomaneio: (data) => get('/dashboard/romaneio', { data }),
  dashboardRendimento: (data, codcont) => get('/dashboard/rendimento', { data, codcont }),

  // Novos painéis consolidados
  dashboardFinanceiro: (dataIni, dataFim) => get('/dashboard/financeiro', { dataIni, dataFim }),
  dashboardVendas: (dataIni, dataFim) => get('/dashboard/vendas', { dataIni, dataFim }),
  dashboardProducao: (data) => get('/dashboard/producao', { data }),
};

/* ---------- Formatação (reaproveitável no React Native com Intl) ---------- */

/** Formata moeda em R$ (pt-BR). */
export const fmtBRL = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v || 0));

/** Formata número com separador pt-BR. */
export const fmtNum = (v, digits = 0) =>
  new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(Number(v || 0));

/** Formata data ISO (yyyy-mm-dd) como dd/mm/aaaa. Aceita Date ou string. */
export function fmtDate(v) {
  if (!v) return '—';
  const d = v instanceof Date ? v : new Date(String(v).slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(d.getTime())) return String(v);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/** Data de hoje em ISO (yyyy-mm-dd). */
export function hojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
