# C000100 - Estoque

> Tabela de estoque por filial do sistema Easily ERP. Contém o saldo atual, movimentações de entrada e saída e controle de estoque por produto em cada loja/filial.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODPRODUTO | VARCHAR(6) | **PK / FK → [[C000025 - Produtos]]** - Produto |
| CODFILIAL | VARCHAR(6) | Código da filial/loja |
| ESTOQUE_ATUAL | FLOAT | Estoque atual |
| ESTOQUE_ANTERIOR | FLOAT | Estoque anterior (último inventário) |
| ESTOQUE_ENTRADA | FLOAT | Total de entradas no período |
| ESTOQUE_SAIDA | FLOAT | Total de saídas no período |
| ESTOQUE_INICIAL | FLOAT | Estoque inicial do período |
| ULTIMA_SAIDA | TIMESTAMP | Data da última saída |
| ULTIMA_ENTRADA | TIMESTAMP | Data da última entrada |
| CUSTO_MEDIO | FLOAT | Custo médio do produto |
| CUSTO_UNITARIO | FLOAT | Custo unitário |
| PRECO_VENDA | FLOAT | Preço de venda |
| LOCALIZACAO | VARCHAR(50) | Localização no depósito |
| DATA_ATUALIZACAO | TIMESTAMP | Data da última atualização |
| ESTOQUE_MINIMO | FLOAT | Estoque mínimo para esta filial |
| ESTOQUE_MAXIMO | FLOAT | Estoque máximo para esta filial |
| PONTO_PEDIDO | FLOAT | Ponto de pedido |
| RESERVA | FLOAT | Estoque reservado (pedidos pendentes) |
| DISPONIVEL | FLOAT | Estoque disponível (ATUAL - RESERVA) |
| LOTE | VARCHAR(20) | Número do lote |
| VALIDADE_LOTE | TIMESTAMP | Validade do lote |
| CODFORNECEDOR | VARCHAR(6) | **FK → [[C000009 - Fornecedores]]** - Fornecedor do lote |
| SITUACAO | INTEGER | Situação (1=Ativo, 2=Inativo) |
| CODEMPRESA | INTEGER | Código da empresa |
| TIPO | VARCHAR(1) | Tipo do estoque (N=Normal, D=Devolucao) |

## Relacionamentos

```
C000100.CODPRODUTO    → C000025.CODIGO
C000100.CODFORNECEDOR → C000009.CODIGO
```

Estoque movimentado por: [[C000048 - Vendas]] (saídas) e [[C000032 - Notas Fiscais Entrada]] (entradas)

## Consultas Comuns

### Posição de estoque de um produto específico
```sql
SELECT
  P.CODIGO,
  P.PRODUTO,
  P.UNIDADE,
  E.CODFILIAL,
  E.ESTOQUE_ATUAL,
  E.ESTOQUE_MINIMO,
  E.ESTOQUE_MAXIMO,
  E.CUSTO_MEDIO,
  E.PRECO_VENDA,
  (E.ESTOQUE_ATUAL * E.CUSTO_MEDIO) AS VALOR_ESTOQUE
FROM C000100 E
  INNER JOIN C000025 P ON E.CODPRODUTO = P.CODIGO
WHERE E.CODPRODUTO = '000001'
ORDER BY E.CODFILIAL;
```

### Produtos com estoque abaixo do mínimo
```sql
SELECT
  P.CODIGO,
  P.PRODUTO,
  P.UNIDADE,
  E.CODFILIAL,
  E.ESTOQUE_ATUAL,
  E.ESTOQUE_MINIMO,
  (E.ESTOQUE_MINIMO - E.ESTOQUE_ATUAL) AS FALTA
FROM C000100 E
  INNER JOIN C000025 P ON E.CODPRODUTO = P.CODIGO
WHERE E.ESTOQUE_MINIMO > 0
  AND (E.ESTOQUE_MINIMO - E.ESTOQUE_ATUAL) > 0
  AND P.ATIVA = '1'
ORDER BY FALTA DESC;
```

### Estoque por grupo de produto
```sql
SELECT
  G.GRUPO,
  P.CODIGO,
  P.PRODUTO,
  P.UNIDADE,
  E.ESTOQUE_ATUAL,
  E.CUSTO_MEDIO,
  (E.ESTOQUE_ATUAL * E.CUSTO_MEDIO) AS VALOR_ESTOQUE
FROM C000100 E
  INNER JOIN C000025 P ON E.CODPRODUTO = P.CODIGO
  LEFT JOIN C000017 G ON P.CODGRUPO = G.CODIGO
WHERE P.ATIVA = '1'
ORDER BY G.GRUPO, P.PRODUTO;
```

### Valor total do estoque
```sql
SELECT
  SUM(E.ESTOQUE_ATUAL * E.CUSTO_MEDIO) AS VALOR_TOTAL_ESTOQUE,
  SUM(E.ESTOQUE_ATUAL) AS TOTAL_UNIDADES,
  COUNT(DISTINCT E.CODPRODUTO) AS QTDE_PRODUTOS
FROM C000100 E
  INNER JOIN C000025 P ON E.CODPRODUTO = P.CODIGO
WHERE P.ATIVA = '1';
```

### Produtos sem movimentação (estoque parado)
```sql
SELECT
  P.CODIGO,
  P.PRODUTO,
  E.ESTOQUE_ATUAL,
  E.ULTIMA_SAIDA,
  CAST(CURRENT_DATE - E.ULTIMA_SAIDA AS INTEGER) AS DIAS_SEM_SAIDA
FROM C000100 E
  INNER JOIN C000025 P ON E.CODPRODUTO = P.CODIGO
WHERE E.ESTOQUE_ATUAL > 0
  AND (E.ULTIMA_SAIDA < CURRENT_DATE - 90 OR E.ULTIMA_SAIDA IS NULL)
  AND P.ATIVA = '1'
ORDER BY DIAS_SEM_SAIDA DESC;
```

### Resumo por filial
```sql
SELECT
  E.CODFILIAL,
  COUNT(DISTINCT E.CODPRODUTO) AS QTDE_PRODUTOS,
  SUM(E.ESTOQUE_ATUAL) AS TOTAL_UNIDADES,
  SUM(E.ESTOQUE_ATUAL * E.CUSTO_MEDIO) AS VALOR_ESTOQUE
FROM C000100 E
  INNER JOIN C000025 P ON E.CODPRODUTO = P.CODIGO
WHERE P.ATIVA = '1'
GROUP BY E.CODFILIAL
ORDER BY E.CODFILIAL;
```

### Produtos acima do estoque máximo
```sql
SELECT
  P.CODIGO,
  P.PRODUTO,
  E.CODFILIAL,
  E.ESTOQUE_ATUAL,
  E.ESTOQUE_MAXIMO,
  (E.ESTOQUE_ATUAL - E.ESTOQUE_MAXIMO) AS EXCESSO
FROM C000100 E
  INNER JOIN C000025 P ON E.CODPRODUTO = P.CODIGO
WHERE E.ESTOQUE_MAXIMO > 0
  AND E.ESTOQUE_ATUAL > E.ESTOQUE_MAXIMO
ORDER BY EXCESSO DESC;
```
