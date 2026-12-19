# Banco de dados — Painéis BSSI

Referência dos objetos Firebird utilizados pela API (`server/index.js`) e pelos
scripts de apoio. O banco é o do sistema Athena/BSSI (arquivo `BASE.FDB`), o mesmo
consultado pelo Delphi.

> Convenção: `SITUACAO = 1` significa **pendente/aberto** e `SITUACAO = 2`
> significa **pago/recebido/fechado**.

## Tabelas

### Movimento de caixa e banco

| Tabela | Uso nos painéis |
|--------|-----------------|
| `C000035` | Plano de contas (`CODIGO`, `CONTA`, `CLASSIFICACAO`, `TIPO`) — usada no DRE e no detalhe de conta |
| `C000041` | Agências bancárias (`CODIGO`, `NOME_AGENCIA`, `CODBANCO`) |
| `C000042` | Lançamentos de banco (`DATA`, `DATAMOV`, `TIPO`, `HISTORICO`, `VALOR`, `CONCILIAR`, `CODCONTA`, `CODCONTACORRENTE`, `DOCUMENTO`) |
| `C000044` | Movimento de caixa (`DATA`, `VALOR`, `ENTRADA`, `SAIDA`, `MOVIMENTO`, `HISTORICO`, `CODCONTA`, `CODCONTA`, `CODCAIXA`, `CODOPERADOR`) |
| `C000045` | Caixa (`CODIGO`, `SITUACAO`, `DATA`) — status `CAIXA ABERTO`/`CAIXA FECHADO` |

### Contas a pagar / receber

| Tabela | Uso |
|--------|-----|
| `C000046` | Contas a **pagar** (`VALOR`, `VALORPAGO`, `SITUACAO`, `DATA_VENCIMENTO`, `DATA_PAGAMENTO`, `DATA_EMISSAO`) |
| `C000049` | Contas a **receber** (`VALOR_ORIGINAL`, `VALOR_ATUAL`, `VALOR_PAGO`, `SITUACAO`, `DATA_VENCIMENTO`, `DATA_PAGAMENTO`, `DATA_EMISSAO`) |

### Vendas e OS

| Tabela | Uso |
|--------|-----|
| `C000048` | Vendas/pedidos (`DATA`, `TOTAL`, `CODCLIENTE`, `CODVENDEDOR`, `HORARIO`, `SITUACAO`) — gráficos de vendas, atividades |
| `C000051` | Ordens de serviço (`TOTAL`, `CONCLUSAO_DATA`, `SITUACAO`) — KPI `os` |

### Produção e estoque

| Tabela | Uso |
|--------|-----|
| `ROMANEIO` | Abate diário (`DATA`, `HORA`, `LOTE`, `BANDA01`, `BANDA02`, `SEQ`, `NOME`, `DESCRICAO`) — romaneio em tempo real |
| `MIUDOS` | Produção de miúdos (ver scripts de rendimento) |
| `PR_MAPAS_ESTOQUE` | Mapas de estoque de carcaças (`DATA`, `LOTE`, `SEQ`, `NOME`/produtor, `DESCRICAO`/gado, `PECA`/`PECA1`, `BANDA01`, `BANDA02`) — carcaças e desossa |
| `ESTOQUE_GRUPO` | **View** de estoque por grupo/produto (`GRUPO`, `CODGRUPO`, `PRODUTO`, `ESTOQUE_INICIAL`, `ENTRADAS`, `SAIDAS`, `ESTOQUE_ATUAL`, `TIPO`) |
| `PARAMETRO_RENDIMENTO_ABATE` | Parâmetros de rendimento por produto (`COD_PRODUTO`, `NOME_PRODUTO`, `CATEGORIA_PRODUTO`, `PERCENTUAL_RENDIMENTO`, `PESO_ESTIMADO_KG`) |

## Views

| View | Definição resumida |
|------|--------------------|
| `ESTOQUE_GRUPO` | Estoque agregado por grupo e produto, usada em `/api/estoque/grupos` e `/api/estoque/grupo/:grupo` |

## Procedures (funções) chamadas pela API

| Procedure | Uso | Endpoint |
|-----------|-----|----------|
| `SP_DIA_SEMANA(data)` | Retorna o dia da semana (`S_DIA`) | `/api/vendas/mes-atual`, `/api/vendas/mes-anterior` |
| `PRC_VENDAMES(datai, dataf)` | Vendas por mês/ano (`VALORES`, `DATAS`, `MES`, `ANO`, `RGB`) | `/api/vendas/12meses` |
| `SP_TP_PGTO(movimento)` | Tipo de pagamento (`S_TP_PGTO`) | `/api/dre/conta/:codconta` |
| `SPR_RENDIMENTO_ABATE_DIARIO(data)` | Projeção de rendimento diário | `/api/rendimento/diario` |
| `SPR_RELATORIO_RENDIMENTO_ABATE(codcont)` | Projeção de rendimento por contrato | `/api/rendimento/contrato` |

### Campos retornados pelas procedures de rendimento

Ambas (`SPR_RENDIMENTO_ABATE_DIARIO` e `SPR_RELATORIO_RENDIMENTO_ABATE`) retornam:

- `DESCRICAO` — nome do item de rendimento
- `PESO_ESPERADO` — peso meta (base do rendimento padrão)
- `PROPORCAO_USADA` — % do peso vivo estimado (ex.: carcaça = `53.32`)
- `PESO_ALCANCADO` — peso real alcançado
- `DIFERENCA` — `peso_alcancado - peso_esperado`
- `PERC_ALCANCADO` — % alcançado
- `PERC_A_ALCANCAR` — % que falta (ou excedente, quando negativo)

## Convenções e cálculos relevantes

- **Rendimento padrão de carcaça**: `53.32%` do peso vivo (usado nas projeções).
- **Cálculo de peso de carcaça no romaneio** (quando só há uma banda):
  - `BANDA01 > 0` e `BANDA02 > 0` → `BANDA01 + BANDA02`
  - `BANDA01 > 0` e `BANDA02 = 0` → `BANDA01 * 2`
  - `BANDA02 > 0` e `BANDA01 = 0` → `BANDA02 * 2`
- **`MOVIMENTO` no caixa (C000044)**: `NOT IN (14,13)` para entradas; `2` = saída de
  caixa; `15` = entrada de banco.
- **Exclusões de saída**: histórico começando com `**RETIRADA DEPOSITO**` ou
  `**RETIRADA**` é excluído dos totais de saída.
- **Resíduo a receber/pagar**: vencimento no ano atual mas emissão no ano anterior
  (`EXTRACT(YEAR FROM DATA_EMISSAO) <> EXTRACT(YEAR FROM CURRENT_DATE)`).

## Referência do script de banco

O arquivo `base_firebird.sql` na raiz contém o dump/script do banco — use como
referência para nomes exatos de colunas e objetos. Os scripts de criação de
procedures de rendimento estão em `scripts/` (ver [Scripts SQL](scripts-sql.md)).
