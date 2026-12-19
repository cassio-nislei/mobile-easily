# 📊 Relatórios Padrão do Sistema

> Mapeamento dos relatórios que o Easily ERP gera automaticamente, baseado na análise dos arquivos `.pas` e `.dfm`.

---

## 📦 Módulo de Produtos e Estoque
**Arquivo:** `lista_produto2.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Relação de Estoque | `C000025 + C000100` | Join produto + estoque |
| Posição de Estoque | `PRC_POSICAO_ESTOQUE` | Stored procedure |
| Relação Sintética | `C000025 + C000100` | Resumo |
| Etiquetas | `C000025 + C000100` | Para impressão de etiquetas |
| Inventário | `C000025 + C000100` | Contagem física |
| Produtos de Balança | `C000025 + C000100` | Filtrado por USA_BALANCA=1 |
| Estoque com Grade | `C000025 + C000021 + C000100` | Triple join com grade |
| Estoque por Fornecedor | `C000025 + C000100` | Order by CODFORNECEDOR |
| Tabela Preços/Fornecedor | `C000025 + C000100` | Order by CODFORNECEDOR |
| Estoque por Marca | `C000025 + C000100` | Order by CODMARCA |
| Tabela Preços/Marca | `C000025 + C000100` | Order by CODMARCA |
| Tabela Preços Sintética | `C000025 + C000100` | Resumo de preços |
| Tabela Preços a Prazo | `C000025 + C000100` | Com condições de pagamento |
| Produtos com Movimentação | `C000032 + C000025 + C000100` | Filtrado por período |
| Relação de Compras | `C000032` | Filtrado por MOVIMENTO=1 |
| Sugestão de Compras | `C000025 + C000100` | Estoque abaixo do mínimo |
| Estoque Grupo/Subgrupo | `C000025 + C000017 + C000018 + C000100` | Agrupado |
| Estoque Mínimo | `C000025 + C000100` | Filtrado estoqueminimo > estoque |
| Serial/Número de Série | `C000022` | Controle por serial |
| PIS/COFINS Entrada | `C000032 + C000025` | Filtrado MOVIMENTO=1 |
| PIS/COFINS Saída | `C000032 + C000025` | Filtrado MOVIMENTO=2 |
| Crédito ICMS | `C000062 + C000061` | NF de Saída |
| Nota Entrada | `C000062 + C000061` | Itens de NF |

---

## 🛒 Módulo de Vendas
**Arquivo:** `lista_venda2.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Resumo de Vendas | `C000048` | Agrupado por período |
| Vendas por Vendedor | `C000048 + C000008` | Join com vendedor |
| Vendas por Cliente | `C000048 + C000007` | Join com cliente |
| Vendas por Produto | `C000048 + C000049` | Detalhado |
| Vendas por Forma Pgto | `C000048` | Campos MEIO_* |
| Vendas por CFOP | `C000048 + C000032` | Agrupado por CFOP |
| Vendas por Marca | `C000048 + C000032 + C000025` | Triple join |
| Comissão de Vendedores | `C000048 + C000008 + C000032` | Cálculo de comissão |

---

## 🧾 Módulo de Notas Fiscais
**Arquivo:** `lista_notasaida.pas`, `lista_notasaida_c.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| NF de Saída | `C000061 + C000007` | Cabeçalho |
| Itens de NF Saída | `C000062 + C000061 + C000025` | Detalhado |
| NF por Cliente | `C000061 + C000007` | Agrupado |
| NF por Período | `C000061` | Filtrado por DATA |
| NF por CFOP | `C000061 + C000062` | Agrupado por CFOP |

---

## 👥 Módulo de Clientes
**Arquivo:** `lista_cliente2.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Relação de Clientes | `C000007` | Completo |
| Clientes por Região | `C000007 + C000005` | Join com região |
| Clientes por Vendedor | `C000007 + C000008` | Join com vendedor |
| Financeiro de Clientes | `C000007 + C000049` | Saldo a receber |

---

## 🏭 Módulo de Fornecedores
**Arquivo:** `lista_fornecedor2.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Relação de Fornecedores | `C000009` | Completo |
| Fornecedores por Cidade | `C000009` | Order by CIDADE |

---

## 💵 Módulo de Caixa
**Arquivo:** `lista_caixa2.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Resumo do Caixa | `C000044` | Por período |
| Caixa por Operador | `C000044 + C000045` | Join com operador |
| Entradas e Saídas | `C000044` | Agrupado por data |
| Movimentação Bancária | `C000042 + C000041` | Join com conta corrente |

---

## 💳 Módulo Financeiro
**Arquivo:** `lista_receber2.pas`, `lista_pagar2.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Contas a Receber | `C000049 + C000007` | Filtrado por SITUACAO |
| Contas a Pagar | `C000046 + C000009` | Filtrado por SITUACAO |
| Fluxo de Caixa | `C000044 + C000049 + C000046` | Consolidado |
| Aging de Recebíveis | `C000049` | Por faixas de atraso |

---

## 🔧 Módulo de OS (Ordens de Serviço)
**Arquivo:** `lista_os.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Relação de OS | `C000051 + C000007` | Cabeçalho |
| Itens de OS | `C000053 + C000051` | Serviços |
| OS por Cliente | `C000051 + C000007` | Filtrado por cliente |
| OS por Técnico | `C000051 + C000053` | Filtrado por técnico |

---

## 📋 Módulo de Contratos
**Arquivo:** `lista_Contratos.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Relação de Contratos | `CONTRATO + ITENSCONTRATO` | Cabeçalho + itens |
| Contratos por Cliente | `CONTRATO + C000007` | Join com cliente |

---

## 📊 Módulo de Resumo de Movimentação
**Arquivo:** `lista_Resumo_MOV.pas`

| Relatório | Query Principal | Observações |
|-----------|----------------|-------------|
| Resumo Movimentação | `C000032` | Agrupado por período |
| Entradas por Fornecedor | `C000032 + C000009` | Filtrado MOVIMENTO=1 |
| Saídas por Cliente | `C000032 + C000007` | Filtrado MOVIMENTO=2 |

---

## 🔍 Módulos de Busca (xloc_*)
**Arquivos:** `xloc_cliente.pas`, `xloc_produto.pas`

| Formulário | Tabela Principal | Campos de Busca |
|------------|-----------------|-----------------|
| xloc_cliente | C000007 | NOME, CPF, CNPJ, CODIGO, CIDADE |
| xloc_produto | C000025 | PRODUTO, CODBARRA, CODIGO, REFERENCIA |
