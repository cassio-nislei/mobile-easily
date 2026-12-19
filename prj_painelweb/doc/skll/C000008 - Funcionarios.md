# C000008 - Funcionários

> Tabela de cadastro de funcionários/vendedores do Easily ERP. Os registros são utilizados como vendedores nas vendas (C000048) e atendentes no caixa (C000051).

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código do funcionário |
| NOME | VARCHAR(80) | Nome completo |
| ENDERECO | VARCHAR(80) | Endereço residencial |
| BAIRRO | VARCHAR(30) | Bairro |
| CIDADE | VARCHAR(40) | Cidade |
| UF | CHAR(2) | Estado (UF) |
| CEP | VARCHAR(10) | CEP |
| TELEFONE1 | VARCHAR(15) | Telefone principal |
| CPF | VARCHAR(14) | CPF |
| RG | VARCHAR(20) | RG |
| DATA_CADASTRO | TIMESTAMP | Data de cadastro |
| CODVENDEDOR | VARCHAR(6) | Código do vendedor associado |
| COMISSAO | FLOAT | Percentual de comissão |
| SITUACAO | INTEGER | Situação (0=Ativo, 1=Inativo) |
| CARGO | VARCHAR(40) | Cargo / função |
| DATA_ADMISSAO | TIMESTAMP | Data de admissão |
| DATA_DEMISSAO | TIMESTAMP | Data de demissão |
| NASCIMENTO | TIMESTAMP | Data de nascimento |
| CELULAR | VARCHAR(15) | Celular |
| EMAIL | VARCHAR(80) | E-mail |
| SENHA | VARCHAR(20) | Senha de acesso ao sistema |
| COMISSAO_VENDA | FLOAT | Comissão sobre vendas (%) |
| COMISSAO_SERVICO | FLOAT | Comissão sobre serviços (%) |
| COMISSAO_PRODUTO | FLOAT | Comissão sobre produtos (%) |
| META_MENSAL | FLOAT | Meta de vendas mensal |
| CODUSUARIO | INTEGER | ID do usuário no sistema |
| CODEMPRESA | INTEGER | Empresa (default 1) |

## Relacionamentos

```
C000008.CODIGO → C000048.CODVENDEDOR  (vendas)
C000008.CODIGO → C000051.CODVENDEDOR  (atendente/caixa)
C000008.CODIGO → C000007.CODVENDEDOR  (vendedor do cliente)
```

## Consultas Comuns

### Listar funcionários ativos
```sql
SELECT
  CODIGO,
  NOME,
  CARGO,
  DATA_ADMISSAO,
  COMISSAO,
  SITUACAO
FROM C000008
WHERE SITUACAO = 0
ORDER BY NOME;
```

### Vendedores ativos
```sql
SELECT
  CODIGO,
  NOME,
  CARGO,
  COMISSAO,
  COMISSAO_VENDA,
  META_MENSAL
FROM C000008
WHERE SITUACAO = 0
  AND CARGO LIKE '%VENDEDOR%'
ORDER BY NOME;
```

### Resumo de vendas por vendedor no mês
```sql
SELECT
  V.NOME AS VENDEDOR,
  COUNT(DISTINCT VD.CODIGO) AS QTD_VENDAS,
  COUNT(DISTINCT VD.CODCLIENTE) AS QTD_CLIENTES,
  SUM(VD.TOTAL) AS TOTAL_VENDAS
FROM C000048 VD
  INNER JOIN C000008 V ON VD.CODVENDEDOR = V.CODIGO
WHERE VD.DATA_VENDA BETWEEN '01.07.2026' AND '31.07.2026'
  AND VD.SITUACAO = 'A'
GROUP BY V.NOME
ORDER BY TOTAL_VENDAS DESC;
```

### Vendas por vendedor com comissão
```sql
SELECT
  V.NOME AS VENDEDOR,
  SUM(VD.TOTAL) AS TOTAL_VENDAS,
  V.COMISSAO_VENDA AS PERC_COMISSAO,
  SUM(VD.TOTAL) * V.COMISSAO_VENDA / 100 AS VALOR_COMISSAO
FROM C000048 VD
  INNER JOIN C000008 V ON VD.CODVENDEDOR = V.CODIGO
WHERE VD.DATA_VENDA BETWEEN '01.07.2026' AND '31.07.2026'
  AND VD.SITUACAO = 'A'
GROUP BY V.NOME, V.COMISSAO_VENDA
ORDER BY VALOR_COMISSAO DESC;
```

### Funcionários por cargo
```sql
SELECT
  CARGO,
  COUNT(*) AS QUANTIDADE
FROM C000008
WHERE SITUACAO = 0
GROUP BY CARGO
ORDER BY QUANTIDADE DESC;
```

### Funcionários demitidos
```sql
SELECT
  CODIGO,
  NOME,
  CARGO,
  DATA_ADMISSAO,
  DATA_DEMISSAO
FROM C000008
WHERE SITUACAO = 1
  AND DATA_DEMISSAO IS NOT NULL
ORDER BY DATA_DEMISSAO DESC;
```

### Funcionários com atendimentos no caixa
```sql
SELECT
  F.NOME AS ATENDENTE,
  COUNT(A.CODIGO) AS QTD_ATENDIMENTOS,
  SUM(A.TOTAL) AS TOTAL_RECEBIDO
FROM C000051 A
  INNER JOIN C000008 F ON A.CODVENDEDOR = F.CODIGO
WHERE A.DATA BETWEEN '01.07.2026' AND '31.07.2026'
GROUP BY F.NOME
ORDER BY TOTAL_RECEBIDO DESC;
```
