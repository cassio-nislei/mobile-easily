# Client — Painéis BSSI (React)

Frontend React (Vite) que replica os painéis do Delphi (`Udashboard.pas`) e expõe
os mesmos dados via API. Roda no navegador e é o mesmo contrato de dados que um
app **React Native** pode consumir no futuro.

## Como rodar

```bash
# 1. Suba a API (na raiz do projeto)
npm run server          # http://localhost:3333 (Firebird ou modo demonstração)

# 2. Suba o frontend (neste diretório)
npm install
npm run dev             # http://localhost:5173
```

O Vite faz proxy de `/api` para `http://localhost:3333`, então nenhuma
configuração extra é necessária no navegador.

Para produção:

```bash
npm run build           # gera dist/
npm run preview         # serve o build localmente
```

## Páginas

| Rota | Conteúdo | Endpoints usados |
|------|----------|------------------|
| Visão Geral | KPIs (Entradas, Saídas, Caixa, Vendas, Contas), status do caixa, linha Venda Mês Atual × Anterior, pizza Movimento, barras Vendas 12 meses, Compras e Vendas do ANO, lista Estoque por grupo | `/resumo`, `/movimento`, `/vendas/*`, `/compras-vendas/ano`, `/estoque/grupos` |
| Painel Financeiro | Fluxo de caixa (entradas × saídas), pagamentos × recebimentos 30 dias, DRE por classificação, compras e vendas do ano | `/dashboard/financeiro` |
| Contas | A Pagar / A Receber: pagos/recebidos hoje, pendentes, atrasadas, vencem hoje + série 30 dias | `/contas/pagar*`, `/contas/receber*` |
| DRE | Resultado por classificação, contas com drilldown de lançamentos | `/dre`, `/dre/conta/:codconta` |
| Painel de Vendas | KPIs de vendas (faturamento, nº vendas, ticket médio), mês atual × anterior, 12 meses, por vendedor, top clientes, atividades | `/dashboard/vendas` |
| Produção e Rendimento | Abate por hora, lotes do dia, carcaças por lote, rendimento esperado × alcançado, produção de desossa | `/dashboard/producao` |
| Romaneio | Animais, lotes, peso carcaça/real, por hora (real-time com polling), lotes do dia | `/romaneio`, `/romaneio/real-time` |
| Rendimento | Diário / Contrato / Parâmetros de rendimento | `/rendimento/*` |
| Estoque | Estoque por grupo (detalhe clicável), carcaças, produção de desossa e de miúdos | `/estoque/*`, `/producao/desossa`, `/estoque/miudos` |
| — (bundles mobile) | Cada tela consolidada em uma única chamada | `/dashboard/principal`, `/dashboard/contas`, `/dashboard/estoque`, `/dashboard/romaneio`, `/dashboard/rendimento`, `/dashboard/financeiro`, `/dashboard/vendas`, `/dashboard/producao` |

## Estrutura

```
src/
  config.js               # API_BASE_URL, polling, timeouts
  api.js                  # cliente HTTP (fetch) — mesmos métodos para RN
  hooks.js                # useAsync
  App.jsx                 # shell (sidebar + filtro de datas + navegação)
  components/
    ui.jsx                # Panel, KpiCard, DataTable, Loading, SourceTag…
    charts.jsx            # wrappers Chart.js (Line, Bar, Pie, Doughnut…)
  pages/
    DashboardPrincipal.jsx
    FinanceiroPage.jsx
    ContasPage.jsx
    VendasPage.jsx
    ProducaoPage.jsx
    RomaneioPage.jsx
    RendimentoPage.jsx
    EstoquePage.jsx
    DrePage.jsx
```

## Configuração

| Variável (VITE_*) | Padrão | Descrição |
|-------------------|--------|-----------|
| `VITE_API_BASE_URL` | `/api` | URL base da API. No navegador use `/api` (proxy). Para RN use `http://IP:3333/api`. |
| `VITE_POLL_INTERVAL` | `5000` | Intervalo de polling do Romaneio em tempo real (ms). |
| `VITE_FETCH_TIMEOUT` | `15000` | Timeout das chamadas HTTP (ms). |

## Consumindo no React Native (futuro)

A camada de API (`src/api.js`) usa apenas `fetch` e uma base URL configurável —
exatamente o que um app React Native precisa. Para reaproveitar:

1. Copie `src/config.js` e `src/api.js` para o projeto RN.
2. Em `config.js`, aponte `API_BASE_URL` para o endereço do servidor na rede:

```js
// config.js (no React Native)
export const API_BASE_URL = 'http://192.168.0.10:3333/api'; // IP do PC + porta da API
```

3. Use os mesmos métodos. Para cada tela, prefira os endpoints consolidados
   (`api.dashboard*`) — uma única chamada carrega tudo que a tela precisa:

```js
import { api, fmtBRL } from './api';

async function exemplo() {
  const hoje = new Date();
  const dataIni = hoje.toISOString().slice(0, 10);

  // Visão geral em uma chamada (resumo + vendas + estoque + contas + atividades)
  const geral = await api.dashboardPrincipal(dataIni, dataIni);
  console.log('Vendas do dia:', fmtBRL(geral.resumo.vendas));

  // Estoque (grupos + carcaças + desossa + miúdos) também em uma única chamada
  const estoque = await api.dashboardEstoque();

  const romaneio = await api.romaneioRealtime();
  console.log('Abate agora:', romaneio.pontos);
}
```

Todos os endpoints retornam JSON simples e estável (contagem, valores, `_source`
indicando `firebird` ou `mock`), o que facilita renderizar no React Native com
`FlatList`, `ScrollView` ou gráficos com `react-native-chart-kit` / `victory-native`.

> Dica: no desenvolvimento RN, o dispositivo/emulador precisa acessar o PC pela
> rede — use o IP local da máquina (ex.: `ipconfig` no Windows) em `API_BASE_URL`,
> e rode o servidor com `npm run server`.

## Lista de endpoints da API

```
GET /api/health
GET /api/resumo?dataIni=&dataFim=
GET /api/movimento?dataIni=&dataFim=
GET /api/vendas/mes-atual?dataIni=&dataFim=
GET /api/vendas/mes-anterior?dataIni=&dataFim=
GET /api/vendas/12meses
GET /api/compras-vendas/ano
GET /api/contas/pagar
GET /api/contas/receber
GET /api/contas/pagar/serie
GET /api/contas/receber/serie
GET /api/vendas/resumo?dataIni=&dataFim=
GET /api/vendas/vendedores?dataIni=&dataFim=
GET /api/vendas/clientes?dataIni=&dataFim=
GET /api/estoque/grupos
GET /api/estoque/grupo/:grupo
GET /api/estoque/carcacas
GET /api/estoque/miudos
GET /api/producao/desossa
GET /api/dre?dataIni=&dataFim=
GET /api/dre/conta/:codconta?dataIni=&dataFim=
GET /api/romaneio?data=
GET /api/romaneio/real-time
GET /api/rendimento/diario?data=
GET /api/rendimento/contrato?codcont=
GET /api/rendimento/parametros
GET /api/dashboard/atividades?dataIni=&dataFim=
GET /api/dashboard/principal?dataIni=&dataFim=
GET /api/dashboard/contas
GET /api/dashboard/estoque
GET /api/dashboard/romaneio?data=
GET /api/dashboard/rendimento?data=&codcont=
GET /api/dashboard/financeiro?dataIni=&dataFim=
GET /api/dashboard/vendas?dataIni=&dataFim=
GET /api/dashboard/producao?data=
```

> Os métodos `api.dashboard*` (em `src/api.js`) espelham esses bundles — use-os
> nas telas para carregar tudo em uma única requisição.
