# API — Painéis BSSI

API Express em `server/index.js`. Todas as respostas são JSON e incluem o campo
`_source` (`"firebird"` ou `"mock"`). A porta padrão é `3333` (`API_PORT`).

- Parâmetros de data: formato ISO `YYYY-MM-DD` (ex.: `dataIni=2026-08-01`).
- Endpoint base no navegador: `/api` (proxy do Vite). Ex.: `/api/resumo`.
- Base URL para React Native: `http://<IP>:3333/api`.

## Health

### `GET /api/health`

Status da conexão com o Firebird.

```json
{
  "online": false,
  "mock": true,
  "message": "Firebird offline — usando dados de demonstração",
  "lastError": "Error: connect ECONNREFUSED ..."
}
```

## Dashboard principal (Visão Geral)

### `GET /api/resumo?dataIni=&dataFim=`

KPIs do dashboard principal. Réplica das queries `query` + `qrcx` do Delphi.

| Campo | Origem (Firebird) |
|-------|-------------------|
| `caixa` | `SUM(ENTRADA)` em C000044 |
| `total_entrada` | `SUM(VALOR)` em C000044 (`MOVIMENTO NOT IN (14,13)`, `VALOR > 0`) |
| `total_saida` | `SUM(VALOR)` em C000044 (`VALOR < 0`, exclui `**RETIRADA**`) |
| `contas_pagar` | `SUM(VALORPAGO)` em C000046 (`SITUACAO = 2`) |
| `contas_receber` | `SUM(VALOR_PAGO)` em C000049 (`SITUACAO = 2`) |
| `vendas` | `SUM(TOTAL)` em C000048 |
| `os` | `SUM(TOTAL)` em C000051 (`SITUACAO = 'FECHADA'`) |
| `saida_caixa` | `SUM(VALOR)` em C000044 (`MOVIMENTO = 2`, `VALOR < 0`) |
| `entrada_banco` | `SUM(VALOR)` em C000044 (`MOVIMENTO = 15`, `VALOR > 0`) |
| `caixa_status` | `CAIXA ABERTO`/`CAIXA FECHADO` conforme C000045 (código `000001`) |

```json
{
  "caixa": 18432.5,
  "total_entrada": 258910.75,
  "total_saida": 197433.2,
  "contas_pagar": 84710.35,
  "contas_receber": 112340.9,
  "vendas": 376854.6,
  "os": 42310.0,
  "saida_caixa": 15870.0,
  "entrada_banco": 218400.0,
  "caixa_status": "CAIXA ABERTO",
  "caixa_data": "2026-08-05",
  "_source": "firebird"
}
```

### `GET /api/movimento?dataIni=&dataFim=`

Entradas × Saídas (gráfico de pizza).

```json
{
  "dados": [
    { "label": "Entradas", "valores": 258910.75, "rgb": "227,233,235" },
    { "label": "Saídas", "valores": 197433.2, "rgb": "255,99,71" }
  ],
  "_source": "mock"
}
```

### `GET /api/vendas/mes-atual?dataIni=&dataFim=`

Vendas do mês atual por dia (linha). Réplica da query do Delphi com `SP_DIA_SEMANA`.

```json
{
  "dados": [
    { "dia": "Qua : 2026-08-05", "data": "2026-08-05", "valor": 13250, "rgb": "30,144,255" }
  ]
}
```

### `GET /api/vendas/mes-anterior?dataIni=&dataFim=`

Vendas do mês anterior por dia, mesma forma (sobreposta ao mês atual).

### `GET /api/vendas/12meses`

Vendas dos 12 últimos meses (barras). Réplica da procedure `PRC_VENDAMES`.

```json
{
  "dados": [
    { "valores": 315000, "datas": 8, "mes": "AGOSTO", "ano": 2026, "rgb": "82,115,233" }
  ]
}
```

### `GET /api/compras-vendas/ano`

Compras e Vendas do ano (barras horizontais). Réplica da query `queryVC`.

Labels: `RESIDUO A RECEBER`, `RESIDUO A PAGAR`, `A RECEBER`, `A PAGAR`, `RECEBIDO`, `PAGO`.

## Contas a pagar / receber

### `GET /api/contas/pagar`

Acompanhamento de contas a pagar (hoje).

```json
{
  "pagamentos_hoje": 3210.5,
  "qtde_pagas_hoje": 4,
  "pagas_hoje": 3210.5,
  "pendentes": 84710.35,
  "qtde_pendentes": 38,
  "atrasadas": 15230.8,
  "qtde_atrasadas": 7,
  "vencem_hoje": 4300.0,
  "_source": "mock"
}
```

### `GET /api/contas/receber`

Mesma estrutura para contas a receber (`recebidos_hoje`, `qtde_recebidas_hoje`, …).

### `GET /api/contas/pagar/serie`

Evolução diária dos últimos 30 dias (`SITUACAO = 2`).

```json
{
  "dados": [
    { "dia": "2026-07-07", "valor": 4210 }
  ]
}
```

### `GET /api/contas/receber/serie`

Mesma forma para recebimentos.

## Estoque

### `GET /api/estoque/grupos`

Estoque por grupo (listagem do dashboard). Consulta a view `ESTOQUE_GRUPO` e soma
as carcaças (`BANDA01 + BANDA02` de `PR_MAPAS_ESTOQUE`, label `CARCACAS`).

### `GET /api/estoque/grupo/:grupo`

Tabela de produtos de um grupo (`ESTOQUE_GRUPO WHERE GRUPO = :grupo`).

```json
{
  "dados": [
    {
      "produto": "QUARTO TRASEIRO",
      "estoque_inicial": 12000,
      "entradas": 5400,
      "saidas": 3800,
      "estoque_atual": 13600,
      "grupo": "CARNES BOVINAS",
      "tipo": "00"
    }
  ]
}
```

### `GET /api/estoque/carcacas`

Mapas de estoque de carcaças (`PR_MAPAS_ESTOQUE`): data, lote, produtor, gado,
banda 01/02 com pesos.

### `GET /api/producao/desossa`

Mesma consulta de `PR_MAPAS_ESTOQUE` (produção de desossa).

### `GET /api/estoque/miudos`

Produção de miúdos (`MIUDOS` × `C000025`): data de emissão, código do produto,
nome, turno, peças (`QTDEPC`), kg (`QTDEKG`), caixas (`QTDECX`) e status.

```json
{
  "dados": [
    {
      "data": "2026-08-03T03:00:00.000Z",
      "codigo": 2,
      "codigoproduto": "000011",
      "produto": "FIGADO",
      "turno": 1,
      "pecas": 1,
      "kg": 25.7,
      "caixas": 1,
      "status": "D"
    }
  ]
}
```

## DRE (Demonstrativo de Resultados)

### `GET /api/dre?dataIni=&dataFim=`

Resultado por conta e classificação (C000042/C000044 × C000035). Padrão: ano atual.

```json
{
  "dados": [
    {
      "classificacao": "1",
      "tipo": 1,
      "nome_conta": "RECEITAS DE VENDAS",
      "total": 376854.6,
      "codconta": "000001"
    }
  ]
}
```

### `GET /api/dre/conta/:codconta?dataIni=&dataFim=`

Drilldown dos lançamentos de uma conta. Consulta C000042 (movimentos de banco) com
detalhes do banco/agência; se falhar, tenta C000044 (caixa). Réplica da `queryDREX`.

```json
{
  "dados": [
    {
      "data": "2026-08-02",
      "datamov": "2026-08-02",
      "tipo": "RECEITAS",
      "historico": "Lançamento #1000",
      "valor": 3200,
      "conciliar": "CONFERIDO",
      "banco": "BANCO DO BRASIL",
      "nome_agencia": "AG. CENTRAL",
      "conta": "CONTA 000001",
      "documento": "50000"
    }
  ]
}
```

## Romaneio (tempo real)

### `GET /api/romaneio?data=`

Resumo do romaneio de abate do dia: animais, lotes, peso carcaça/real, por hora e
por lote (tabela `ROMANEIO`).

```json
{
  "data": "2026-08-05",
  "resumo": {
    "animais": 180,
    "lotes": 6,
    "peso_carcaca": 47700,
    "peso_real": 46890
  },
  "por_hora": [
    { "hora": "05:00", "animais": 9, "banda1": 1180, "banda2": 1200, "peso": 2380 }
  ],
  "lotes": [
    { "lote": "001", "animais": 30, "peso": 7900 }
  ]
}
```

### `GET /api/romaneio/real-time`

Polling do gráfico em tempo real. Retorna `pontos` com 24 posições (0–23) e o
timestamp `agora`. Quando online, só tem valores até a hora atual.

```json
{
  "pontos": [
    { "hora": 5, "animais": 9, "banda1": 1180, "banda2": 1200, "peso": 2380 }
  ],
  "agora": "2026-08-05T14:30:00.000Z"
}
```

## Rendimento de abate

### `GET /api/rendimento/diario?data=`

Projeção de rendimento do dia. Réplica de `SPR_RENDIMENTO_ABATE_DIARIO(:data)`.

```json
{
  "dados": [
    {
      "descricao": "TOTAL MEIAS-CARCAÇAS REAL DO DIA (BANDA 01 + BANDA 02)",
      "peso_esperado": 25494,
      "proporcao_usada": 53.32,
      "peso_alcancado": 25060,
      "diferenca": -434,
      "perc_alcancado": 98.3,
      "perc_a_alcancar": 1.7
    }
  ]
}
```

### `GET /api/rendimento/contrato?codcont=`

Mesma estrutura por contrato. Réplica de `SPR_RELATORIO_RENDIMENTO_ABATE(:codcont)`.
`codcont` padrão `1`.

### `GET /api/rendimento/parametros`

Tabela de parâmetros de rendimento (`PARAMETRO_RENDIMENTO_ABATE`).

```json
{
  "dados": [
    {
      "cod_produto": "P00001",
      "nome_produto": "Quarto Traseiro (Sem Aranha)",
      "categoria_produto": "Carcaças e Quartos",
      "percentual_rendimento": 25.66,
      "peso_estimado_kg": 128.3
    }
  ]
}
```

## Atividades

### `GET /api/dashboard/atividades?dataIni=&dataFim=`

Últimos 20 registros de atividades (C000048) — tabela "Registros de Atividades".

```json
{
  "dados": [
    {
      "data": "2026-08-05",
      "total": 3240.5,
      "codcliente": "1000",
      "codvendedor": "10",
      "horario": "08:00",
      "situacao": 1
    }
  ]
}
```

## Painel de vendas

### `GET /api/vendas/resumo?dataIni=&dataFim=`

KPIs do painel de vendas: número de vendas, dias com venda, total e ticket médio.

```json
{
  "qtde": 142,
  "dias": 22,
  "total": 376854.6,
  "ticket_medio": 2653.91,
  "_source": "mock"
}
```

### `GET /api/vendas/vendedores?dataIni=&dataFim=`

Vendas por vendedor no período (`C000048` × `C000008`), ordenado por total decrescente.

```json
{
  "dados": [
    { "codigo": "10", "nome": "CARLOS EDUARDO", "qtde": 22, "total": 68000, "rgb": "30,144,255" }
  ],
  "_source": "mock"
}
```

### `GET /api/vendas/clientes?dataIni=&dataFim=`

Top 10 clientes por venda no período (`C000048` × `C000007`).

```json
{
  "dados": [
    { "codigo": "1000", "nome": "FRIGORIFICO BOM SABOR", "qtde": 3, "total": 42000, "rgb": "30,144,255" }
  ],
  "_source": "mock"
}
```

## Endpoints consolidados (mobile) — `/api/dashboard/*`

Cada tela em uma única chamada, agregando os buscadores individuais acima.
Recomendados para o app React Native (menos round-trips, forma estável) e já
usados pelas páginas web (ex.: `EstoquePage` usa `api.dashboardEstoque()`).

Todas as respostas incluem `_source` (do primeiro componente) e `_sources`
(origem individual de cada bloco).

### `GET /api/dashboard/principal?dataIni=&dataFim=`

Agrega tudo que a Visão Geral precisa:

```json
{
  "resumo": { "caixa": 18432.5, "vendas": 376854.6, "_source": "mock" },
  "movimento": { "dados": [ { "label": "Entradas", "valores": 258910.75 } ] },
  "vendas_mes_atual": { "dados": [] },
  "vendas_mes_anterior": { "dados": [] },
  "vendas_12_meses": { "dados": [] },
  "compras_vendas_ano": { "dados": [] },
  "estoque_grupos": { "dados": [] },
  "contas": { "pagar": { "...": "" }, "receber": { "...": "" } },
  "atividades": { "dados": [] },
  "_source": "mock",
  "_sources": { "resumo": "mock", "movimento": "mock", "...": "mock" }
}
```

Campos equivalentes a: `/resumo`, `/movimento`, `/vendas/mes-atual`,
`/vendas/mes-anterior`, `/vendas/12meses`, `/compras-vendas/ano`,
`/estoque/grupos`, `/contas/pagar`, `/contas/receber`, `/dashboard/atividades`.

### `GET /api/dashboard/contas`

```json
{
  "pagar": { "pendentes": 84710.35, "_source": "mock" },
  "receber": { "recebidos_hoje": 3210.5 },
  "pagar_serie": { "dados": [] },
  "receber_serie": { "dados": [] },
  "_source": "mock",
  "_sources": { "pagar": "mock", "receber": "mock", "pagar_serie": "mock", "receber_serie": "mock" }
}
```

### `GET /api/dashboard/estoque`

```json
{
  "grupos": { "dados": [ { "label": "CARNES BOVINAS", "valores": 84213.5 } ] },
  "carcacas": { "dados": [] },
  "desossa": { "dados": [] },
  "miudos": { "dados": [] },
  "_source": "mock",
  "_sources": { "grupos": "mock", "carcacas": "mock", "desossa": "mock", "miudos": "mock" }
}
```

`grupos` equivale a `/estoque/grupos`; `carcacas` e `desossa` são a mesma
consulta de `PR_MAPAS_ESTOQUE` (forma de `/estoque/carcacas`); `miudos` é a
produção de miúdos da tabela `MIUDOS` (forma de `/estoque/miudos`).

### `GET /api/dashboard/romaneio?data=`

```json
{
  "romaneio": { "data": "2026-08-05", "resumo": { "animais": 180 }, "por_hora": [], "lotes": [] },
  "real_time": { "pontos": [ { "hora": 5, "animais": 9 } ], "agora": "..." },
  "_source": "mock",
  "_sources": { "romaneio": "mock", "real_time": "mock" }
}
```

### `GET /api/dashboard/rendimento?data=&codcont=`

```json
{
  "diario": { "dados": [] },
  "contrato": { "dados": [] },
  "parametros": { "dados": [] },
  "_source": "mock",
  "_sources": { "diario": "mock", "contrato": "mock", "parametros": "mock" }
}
```

### `GET /api/dashboard/financeiro?dataIni=&dataFim=`

Painel financeiro: fluxo de caixa + contas a pagar/receber + DRE + compras x vendas do ano.

```json
{
  "resumo": { "caixa": 18432.5, "total_entrada": 258910.75, "total_saida": 197433.2 },
  "movimento": { "dados": [ { "label": "Entradas", "valores": 258910.75 } ] },
  "contas": { "pagar": { "pendentes": 84710.35 }, "receber": { "pendentes": 112340.9 } },
  "pagar_serie": { "dados": [] },
  "receber_serie": { "dados": [] },
  "dre": { "dados": [] },
  "compras_vendas_ano": { "dados": [] },
  "_source": "mock",
  "_sources": { "resumo": "mock", "movimento": "mock", "contas_pagar": "mock", "contas_receber": "mock", "pagar_serie": "mock", "receber_serie": "mock", "dre": "mock", "compras_vendas_ano": "mock" }
}
```

Campos equivalentes a: `/resumo`, `/movimento`, `/contas/pagar`, `/contas/receber`,
`/contas/pagar/serie`, `/contas/receber/serie`, `/dre`, `/compras-vendas/ano`.

### `GET /api/dashboard/vendas?dataIni=&dataFim=`

Painel de vendas: resumo + comparativos + vendedores + top clientes + atividades.

```json
{
  "resumo": { "qtde": 142, "dias": 22, "total": 376854.6, "ticket_medio": 2653.91 },
  "vendas_mes_atual": { "dados": [] },
  "vendas_mes_anterior": { "dados": [] },
  "vendas_12_meses": { "dados": [] },
  "vendedores": { "dados": [] },
  "clientes": { "dados": [] },
  "compras_vendas_ano": { "dados": [] },
  "atividades": { "dados": [] },
  "_source": "mock",
  "_sources": { "resumo": "mock", "vendas_mes_atual": "mock", "vendas_mes_anterior": "mock", "vendas_12_meses": "mock", "vendedores": "mock", "clientes": "mock", "compras_vendas_ano": "mock", "atividades": "mock" }
}
```

Campos equivalentes a: `/vendas/resumo`, `/vendas/mes-atual`, `/vendas/mes-anterior`,
`/vendas/12meses`, `/vendas/vendedores`, `/vendas/clientes`, `/compras-vendas/ano`,
`/dashboard/atividades`.

### `GET /api/dashboard/producao?data=`

Painel de produção e rendimento: romaneio (abate) + carcaças + desossa + rendimento do dia.

```json
{
  "romaneio": { "data": "2026-08-05", "resumo": { "animais": 180, "lotes": 6 }, "por_hora": [], "lotes": [] },
  "real_time": { "pontos": [ { "hora": 5, "animais": 9 } ], "agora": "..." },
  "carcacas": { "dados": [] },
  "desossa": { "dados": [] },
  "rendimento": { "dados": [] },
  "estoque_grupos": { "dados": [] },
  "_source": "mock",
  "_sources": { "romaneio": "mock", "real_time": "mock", "carcacas": "mock", "desossa": "mock", "rendimento": "mock", "estoque_grupos": "mock" }
}
```

Campos equivalentes a: `/romaneio`, `/romaneio/real-time`, `/estoque/carcacas`,
`/producao/desossa`, `/rendimento/diario`, `/estoque/grupos`.

## Tabela-resumo dos endpoints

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

## Consumo no frontend

Os métodos em `client/src/api.js` espelham esses endpoints. Nas telas, use os
bundles consolidados (`api.dashboard*`) para carregar tudo em uma chamada:

```js
import { api, fmtBRL, fmtDate } from './api';

const resumo = await api.resumo('2026-08-01', '2026-08-05');
console.log('Vendas:', fmtBRL(resumo.vendas));

// Uma chamada para a tela inteira:
const geral = await api.dashboardPrincipal('2026-08-01', '2026-08-05');
console.log('Caixa:', fmtBRL(geral.resumo.caixa));
```
