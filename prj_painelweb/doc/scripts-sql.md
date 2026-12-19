# Scripts SQL — Painéis BSSI

Scripts de apoio em `scripts/`, usados para criar as tabelas e procedures de
**rendimento de abate** no Firebird. Aplicar no banco BSSI (`BASE.FDB`).

## Arquivos

| Arquivo | O que cria |
|---------|-----------|
| `tabela rendimento miudos.sql` | Tabela de rendimento de miúdos |
| `parametro rendimento.sql` | Tabela `PARAMETRO_RENDIMENTO_ABATE` + 28 produtos em 5 categorias |
| `procedure contrato rendimento.sql` | Versão inicial de procedure de rendimento por contrato |
| `procedure contrato rendimento gereal.sql` | Variação "gereal" da procedure de contrato |
| `procedure contrato rendimento v2.sql` | Versão 2 da procedure de contrato |
| `procedure contrato rendimento gereal v2.sql` | Versão 2 da variação "gereal" |

> As variações `v2` e `gereal v2` são versões mais novas — ao aplicar, prefira as
> `v2` e confira no banco qual procedure final ficou ativa.

## Procedures esperadas

Após aplicar os scripts, o banco deve expor as procedures consumidas pela API:

- `SPR_RENDIMENTO_ABATE_DIARIO(data)` → `/api/rendimento/diario`
- `SPR_RELATORIO_RENDIMENTO_ABATE(codcont)` → `/api/rendimento/contrato`

Ambas retornam linhas com `DESCRICAO`, `PESO_ESPERADO`, `PROPORCAO_USADA`,
`PESO_ALCANCADO`, `DIFERENCA`, `PERC_ALCANCADO`, `PERC_A_ALCANCAR`
(ver [Banco de dados — procedures](banco-dados.md#procedures-funções-chamadas-pela-api)).

## Parâmetros de rendimento (`PARAMETRO_RENDIMENTO_ABATE`)

Tabela consultada por `/api/rendimento/parametros`:

| Coluna | Tipo | Descrição |
|--------|------|-----------|
| `COD_PRODUTO` | texto | Código do produto (ex.: `P00001`) |
| `NOME_PRODUTO` | texto | Nome do produto |
| `CATEGORIA_PRODUTO` | texto | Categoria (ex.: `Carcaças e Quartos`, `Subprodutos Industriais`, `Miúdos Comestíveis`) |
| `PERCENTUAL_RENDIMENTO` | numérico | % de rendimento sobre o peso vivo |
| `PESO_ESTIMADO_KG` | numérico | Peso estimado em kg |

Valores de referência do mock (mesma semântica do banco):

| Produto | Categoria | % | kg |
|---------|-----------|----|----|
| Quarto Traseiro (Sem Aranha) | Carcaças e Quartos | 25.66 | 128.3 |
| Quarto Dianteiro (Bruto) | Carcaças e Quartos | 21.1 | 105.3 |
| Ponta de Agulha / Costelar | Carcaças e Quartos | 6.56 | 32.8 |
| Couro Inteiro Fresco | Subprodutos Industriais | 7.5 | 37.5 |
| Sebo/Gordura de Abate | Subprodutos Industriais | 5.3 | 26.5 |
| Sangue Total Líquido | Subprodutos Industriais | 4.0 | 20.0 |
| Tripas/Intestinos (Lavados e Raspados) | Miúdos Comestíveis | 2.0 | 10.0 |
| Bucho Paulista (Rúmen e Retículo) | Miúdos Comestíveis | 1.6 | 8.0 |
| Fígado | Miúdos Comestíveis | 1.2 | 6.0 |

Rendimento padrão de **carcaça**: `53.32%` do peso vivo.
