# C000025 - Produtos

> Tabela principal de cadastro de produtos do sistema Easily ERP.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código do produto |
| CODBARRA | VARCHAR(14) | Código de barras |
| PRODUTO | VARCHAR(100) | Nome/descrição do produto |
| UNIDADE | VARCHAR(2) | Unidade de medida (UN, KG, LT, etc.) |
| DATA_CADASTRO | TIMESTAMP | Data de cadastro |
| CODGRUPO | VARCHAR(6) | **FK → [[C000017 - Grupos]]** |
| CODSUBGRUPO | VARCHAR(6) | **FK → [[C000018 - Subgrupos]]** |
| CODFORNECEDOR | VARCHAR(6) | **FK → [[C000009 - Fornecedores]]** |
| CODMARCA | VARCHAR(6) | **FK → [[C000019 - Marcas]]** |
| DATA_ULTIMACOMPRA | TIMESTAMP | Data da última compra |
| NOTAFISCAL | VARCHAR(7) | NF da última compra |
| PRECOCUSTO | NUMERIC(15,3) | Preço de custo |
| PRECOVENDA | NUMERIC(15,3) | Preço de venda |
| DATA_ULTIMAVENDA | TIMESTAMP | Data da última venda |
| ESTOQUE | NUMERIC(15,3) | Estoque atual (campo legado) |
| ESTOQUEMINIMO | NUMERIC(15,3) | Estoque mínimo |
| CODALIQUOTA | VARCHAR(5) | Código da alíquota |
| APLICACAO | BLOB | Aplicação do produto |
| LOCALICAZAO | VARCHAR(50) | Localização no depósito |
| PESO | NUMERIC(15,3) | Peso |
| VALIDADE | VARCHAR(20) | Validade |
| COMISSAO | NUMERIC(15,3) | Percentual de comissão |
| USA_BALANCA | INTEGER | Usa balança (0/1) |
| USA_SERIAL | INTEGER | Usa controle de serial (0/1) |
| USA_GRADE | INTEGER | Usa grade (0/1) |
| CODRECEITA | VARCHAR(6) | FK → [[C000024 - Receitas]] |
| FOTO | VARCHAR(80) | Caminho da foto |
| PRECOCUSTO_ANTERIOR | NUMERIC(15,3) | Custo anterior |
| PRECOVENDA_ANTERIOR | NUMERIC(15,3) | Venda anterior |
| CUSTOMEDIO | NUMERIC(15,3) | Custo médio |
| PRECO_PROMOCAO | NUMERIC(15,3) | Preço em promoção |
| DATA_PROMOCAO | TIMESTAMP | Início da promoção |
| FIM_PROMOCAO | TIMESTAMP | Fim da promoção |
| CST | VARCHAR(10) | CST tributário |
| CLASSIFICACAO_FISCAL | VARCHAR(20) | Classificação fiscal |
| NCM | VARCHAR(20) | NCM |
| ALIQUOTA | NUMERIC(15,2) | Alíquota ICMS |
| IPI | NUMERIC(15,2) | IPI |
| REDUCAO | NUMERIC(15,2) | Redução de base |
| QTDE_EMBALAGEM | NUMERIC(15,2) | Qtdade na embalagem |
| TIPO | VARCHAR(30) | Tipo do produto |
| PESO_LIQUIDO | NUMERIC(15,3) | Peso líquido |
| SITUACAO | INTEGER | Situação (1=Ativo, 2=Inativo) |
| PRECOVENDA1..5 | NUMERIC(15,3) | Faixas de preço de venda |
| MARGEM_MINIMA | NUMERIC(15,2) | Margem mínima |
| PISCOFINS | VARCHAR(1) | Situação PIS/COFINS |
| REFERENCIA | VARCHAR(30) | Referência do fornecedor |
| TAMANHO | VARCHAR(6) | Tamanho |
| COR | VARCHAR(6) | Cor |
| CSOSN | VARCHAR(60) | CSOSN (Simples Nacional) |
| CUSTO_ATACADO | FLOAT | Custo atacado |
| UNIDADE_ATACADO | VARCHAR(2) | Unidade atacado |
| PRECOATACADO1..5 | FLOAT | Preços atacado |
| IND_CFOP | VARCHAR(6) | CFOP padrão |
| CODCONTA | VARCHAR(6) | Conta contábil |
| CEST | VARCHAR(15) | CEST |
| CODBARRA_NOVARTIS | VARCHAR(13) | Código barras Novartis |
| USA_LOTE | INTEGER | Usa controle de lote |
| CODEMPRESA | INTEGER | Empresa (default 1) |
| CODLOJA | VARCHAR(6) | Loja |
| ATIVA | VARCHAR(10) | Status ativo/inativo |
| FIFO | INTEGER | Controle FIFO |

## Relacionamentos

```
C000025.CODGRUPO    → C000017.CODIGO
C000025.CODSUBGRUPO → C000018.CODIGO
C000025.CODFORNECEDOR → C000009.CODIGO
C000025.CODMARCA    → C000019.CODIGO
C000025.CODRECEITA  → C000024.CODIGO
```

## Consultas Comuns

### Listar todos os produtos ativos com estoque
```sql
SELECT
  P.CODIGO,
  P.PRODUTO,
  P.UNIDADE,
  P.PRECOVENDA,
  P.ESTOQUEMINIMO,
  E.ESTOQUE_ATUAL,
  G.GRUPO,
  S.SUBGRUPO,
  M.NOME AS FORNECEDOR
FROM C000025 P
  LEFT JOIN C000100 E ON P.CODIGO = E.CODPRODUTO
  LEFT JOIN C000017 G ON P.CODGRUPO = G.CODIGO
  LEFT JOIN C000018 S ON P.CODSUBGRUPO = S.CODIGO
  LEFT JOIN C000009 M ON P.CODFORNECEDOR = M.CODIGO
WHERE P.ATIVA = '1'
ORDER BY P.PRODUTO;
```

### Produtos com estoque abaixo do mínimo
```sql
SELECT
  P.CODIGO,
  P.PRODUTO,
  P.ESTOQUEMINIMO,
  E.ESTOQUE_ATUAL,
  (P.ESTOQUEMINIMO - E.ESTOQUE_ATUAL) AS FALTA
FROM C000025 P
  INNER JOIN C000100 E ON P.CODIGO = E.CODPRODUTO
WHERE P.ESTOQUEMINIMO > 0
  AND (P.ESTOQUEMINIMO - E.ESTOQUE_ATUAL) > 0
ORDER BY P.PRODUTO;
```

### Produtos por grupo e subgrupo
```sql
SELECT
  G.GRUPO,
  S.SUBGRUPO,
  P.CODIGO,
  P.PRODUTO,
  P.UNIDADE,
  P.PRECOVENDA,
  E.ESTOQUE_ATUAL
FROM C000025 P
  LEFT JOIN C000017 G ON P.CODGRUPO = G.CODIGO
  LEFT JOIN C000018 S ON P.CODSUBGRUPO = S.CODIGO
  LEFT JOIN C000100 E ON P.CODIGO = E.CODPRODUTO
WHERE P.ATIVA = '1'
ORDER BY G.GRUPO, S.SUBGRUPO, P.PRODUTO;
```

### Buscar produto por código de barras
```sql
SELECT * FROM C000025 WHERE CODBARRA = '7891234567890';
```

### Produtos de balança
```sql
SELECT CODIGO, PRODUTO, CODBARRA, PRECOVENDA, USA_BALANCA
FROM C000025
WHERE USA_BALANCA = 1
ORDER BY PRODUTO;
```

### Tabela de preços completa
```sql
SELECT
  P.CODIGO,
  P.PRODUTO,
  P.UNIDADE,
  P.PRECOCUSTO,
  P.CUSTOMEDIO,
  P.PRECOVENDA,
  P.PRECOVENDA1,
  P.PRECOVENDA2,
  P.PRECOVENDA3,
  P.PRECOVENDA4,
  P.PRECOVENDA5,
  P.PRECO_PROMOCAO,
  P.CUSTO_ATACADO,
  P.PRECOATACADO1,
  P.PRECOATACADO2,
  P.PRECOATACADO3,
  P.PRECOATACADO4,
  P.PRECOATACADO5,
  E.ESTOQUE_ATUAL
FROM C000025 P
  LEFT JOIN C000100 E ON P.CODIGO = E.CODPRODUTO
WHERE P.ATIVA = '1'
ORDER BY P.PRODUTO;
```
