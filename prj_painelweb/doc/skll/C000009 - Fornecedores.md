# C000009 - Fornecedores

> Tabela de cadastro de fornecedores do Easily ERP. Vinculada aos produtos, contas a pagar e notas fiscais de entrada.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código do fornecedor |
| NOME | VARCHAR(80) | Nome/Razão Social |
| FANTASIA | VARCHAR(80) | Nome fantasia |
| ENDERECO | VARCHAR(80) | Endereço |
| BAIRRO | VARCHAR(30) | Bairro |
| CIDADE | VARCHAR(40) | Cidade |
| UF | CHAR(2) | Estado (UF) |
| CEP | VARCHAR(10) | CEP |
| TELEFONE1 | VARCHAR(15) | Telefone principal |
| TELEFONE2 | VARCHAR(15) | Telefone secundário |
| CONTATO | VARCHAR(80) | Pessoa de contato |
| CPF | VARCHAR(14) | CPF (Pessoa Física) |
| CNPJ | VARCHAR(18) | CNPJ (Pessoa Jurídica) |
| IE | VARCHAR(20) | Inscrição Estadual |
| IM | VARCHAR(20) | Inscrição Municipal |
| DATA_CADASTRO | TIMESTAMP | Data de cadastro |
| SITUACAO | INTEGER | Situação (0=Ativo, 1=Inativo) |
| EMAIL | VARCHAR(80) | E-mail |
| CELULAR | VARCHAR(15) | Celular |
| HOMEPAGE | VARCHAR(100) | Site do fornecedor |
| OBS | BLOB | Observações |
| CODCONTA | VARCHAR(6) | Conta contábil |
| NUMERO | VARCHAR(10) | Número do endereço |
| COMPLEMENTO | VARCHAR(30) | Complemento |
| CODMUNICIPIO | VARCHAR(7) | Código IBGE do município |
| PAIS | VARCHAR(3) | Código do país |
| TIPO | VARCHAR(1) | Tipo (F=Física, J=Jurídica) |
| DDD | VARCHAR(3) | Código DDD |
| CODRECEITA | VARCHAR(6) | FK → [[C000024 - Receitas]] |
| CODEMPRESA | INTEGER | Empresa (default 1) |
| CODLOJA | VARCHAR(6) | Loja |

## Relacionamentos

```
C000009.CODIGO → C000025.CODFORNECEDOR  (produtos)
C000009.CODIGO → C000037.CODFORNECEDOR  (compras/notas de entrada)
C000009.CODIGO → C000031.CODFORNECEDOR  (títulos a pagar)
C000009.CODIGO → C000087.CODFORNECEDOR  (pedidos de compra)
```

## Consultas Comuns

### Listar fornecedores ativos
```sql
SELECT
  CODIGO,
  NOME,
  FANTASIA,
  CIDADE,
  UF,
  CNPJ,
  TELEFONE1,
  CONTATO
FROM C000009
WHERE SITUACAO = 0
ORDER BY NOME;
```

### Buscar fornecedor por CNPJ
```sql
SELECT * FROM C000009
WHERE CNPJ = '12.345.678/0001-90';
```

### Buscar fornecedor por nome (parcial)
```sql
SELECT CODIGO, NOME, FANTASIA, CIDADE, UF
FROM C000009
WHERE UPPER(NOME) LIKE '%DISTRIBUICAO%'
ORDER BY NOME;
```

### Fornecedores com produtos cadastrados
```sql
SELECT
  F.CODIGO,
  F.NOME,
  F.CNPJ,
  COUNT(P.CODIGO) AS QTD_PRODUTOS
FROM C000009 F
  INNER JOIN C000025 P ON F.CODIGO = P.CODFORNECEDOR
WHERE F.SITUACAO = 0
GROUP BY F.CODIGO, F.NOME, F.CNPJ
ORDER BY QTD_PRODUTOS DESC;
```

### Lista de produtos por fornecedor
```sql
SELECT
  F.NOME AS FORNECEDOR,
  P.CODIGO,
  P.PRODUTO,
  P.UNIDADE,
  P.PRECOCUSTO,
  P.PRECOVENDA,
  P.CODBARRA
FROM C000025 P
  INNER JOIN C000009 F ON P.CODFORNECEDOR = F.CODIGO
WHERE P.ATIVA = '1'
  AND F.SITUACAO = 0
ORDER BY F.NOME, P.PRODUTO;
```

### Fornecedores com títulos a pagar em aberto
```sql
SELECT
  F.NOME AS FORNECEDOR,
  F.CNPJ,
  COUNT(T.CODIGO) AS QTD_TITULOS,
  SUM(T.VALOR) AS TOTAL_DEVIDO
FROM C000009 F
  INNER JOIN C000031 T ON F.CODIGO = T.CODFORNECEDOR
WHERE T.SITUACAO = 0
GROUP BY F.NOME, F.CNPJ
ORDER BY TOTAL_DEVIDO DESC;
```

### Fornecedores por cidade/estado
```sql
SELECT
  UF,
  CIDADE,
  COUNT(*) AS QUANTIDADE
FROM C000009
WHERE SITUACAO = 0
GROUP BY UF, CIDADE
ORDER BY UF, CIDADE;
```

### Últimas compras por fornecedor
```sql
SELECT
  F.NOME AS FORNECEDOR,
  P.PRODUTO,
  P.DATA_ULTIMACOMPRA,
  P.NOTAFISCAL,
  P.PRECOCUSTO,
  E.ESTOQUE_ATUAL
FROM C000025 P
  INNER JOIN C000009 F ON P.CODFORNECEDOR = F.CODIGO
  LEFT JOIN C000100 E ON P.CODIGO = E.CODPRODUTO
WHERE P.DATA_ULTIMACOMPRA IS NOT NULL
  AND F.SITUACAO = 0
ORDER BY F.NOME, P.DATA_ULTIMACOMPRA DESC;
```

### Fornecedores inativos
```sql
SELECT CODIGO, NOME, CIDADE, UF, CNPJ
FROM C000009
WHERE SITUACAO = 1
ORDER BY NOME;
```
