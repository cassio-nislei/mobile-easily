# C000046 - Contas Pagar

> Tabela de contas a pagar do sistema Easily ERP. Registra os títulos de pagamento a fornecedores, despesas e obrigações financeiras da empresa.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código do título |
| CODFORNECEDOR | VARCHAR(6) | **FK → [[C000009 - Fornecedores]]** - Fornecedor |
| DOCUMENTO | VARCHAR(20) | Número do documento |
| NOTAFISCAL | VARCHAR(10) | Número da nota fiscal |
| DATA_EMISSAO | TIMESTAMP | Data de emissão |
| DATA_VENCIMENTO | TIMESTAMP | Data de vencimento |
| DATA_PAGO | TIMESTAMP | Data do pagamento |
| VALOR | FLOAT | Valor do título |
| VALORPAGO | FLOAT | Valor efetivamente pago |
| LIQUIDO | FLOAT | Valor líquido |
| DESCONTO | FLOAT | Desconto obtido |
| ACRESCIMO | FLOAT | Acréscimo (juros/multa) |
| SITUACAO | INTEGER | Situação (1=Pendente, 2=Baixada, 3=Cancelada) |
| HISTORICO | BLOB | Histórico/descrição do título |
| TIPO | VARCHAR(10) | Tipo (DUPLICATA, boleto, etc.) |
| CODCONTA | VARCHAR(6) | **FK → [[C000035 - Plano Contas]]** - Conta contábil |
| CODCAIXA | VARCHAR(6) | **FK → [[C000044 - Caixa]]** - Caixa vinculado |
| CODLOJA | VARCHAR(6) | Loja/filial |
| CODBANCO | VARCHAR(6) | Código do banco |
| AGENCIA | VARCHAR(10) | Agência bancária |
| CONTA_BANC | VARCHAR(20) | Conta bancária |
| BANCO_DIGITAL | VARCHAR(10) | Código banco digital |
| PIX_CHAVE | VARCHAR(100) | Chave PIX para pagamento |
| CODEMPRESA | INTEGER | Código da empresa |
| USUARIO_BAIXA | INTEGER | Usuário que realizou a baixa |
| RATEIO | VARCHAR(1) | Possui rateio entre centros de custo |

## Relacionamentos

```
C000046.CODFORNECEDOR → C000009.CODIGO
C000046.CODCONTA      → C000035.CODIGO
C000046.CODCAIXA      → C000044.CODIGO
```

Títulos podem ser originados por: [[C000009 - Fornecedores]] (compras) e [[C000032 - Notas Fiscais Entrada]]

## Consultas Comuns

### Contas a pagar pendentes
```sql
SELECT
  CP.CODIGO,
  CP.DOCUMENTO,
  CP.NOTAFISCAL,
  CP.DATA_EMISSAO,
  CP.DATA_VENCIMENTO,
  CP.VALOR,
  F.NOME AS FORNECEDOR
FROM C000046 CP
  LEFT JOIN C000009 F ON CP.CODFORNECEDOR = F.CODIGO
WHERE CP.SITUACAO = 1
ORDER BY CP.DATA_VENCIMENTO;
```

### Títulos vencidos (pagamentos em atraso)
```sql
SELECT
  CP.CODIGO,
  CP.DOCUMENTO,
  CP.NOTAFISCAL,
  CP.DATA_VENCIMENTO,
  CAST(CURRENT_DATE - CP.DATA_VENCIMENTO AS INTEGER) AS DIAS_ATRASO,
  CP.VALOR,
  F.NOME AS FORNECEDOR,
  F.TELEFONE
FROM C000046 CP
  LEFT JOIN C000009 F ON CP.CODFORNECEDOR = F.CODIGO
WHERE CP.SITUACAO = 1
  AND CP.DATA_VENCIMENTO < CURRENT_DATE
ORDER BY CP.DATA_VENCIMENTO;
```

### Total a pagar por fornecedor
```sql
SELECT
  F.CODIGO,
  F.NOME AS FORNECEDOR,
  COUNT(CP.CODIGO) AS QTDE_TITULOS,
  SUM(CP.VALOR) AS TOTAL_PENDENTE
FROM C000046 CP
  INNER JOIN C000009 F ON CP.CODFORNECEDOR = F.CODIGO
WHERE CP.SITUACAO = 1
GROUP BY F.CODIGO, F.NOME
ORDER BY TOTAL_PENDENTE DESC;
```

### Pagamentos realizados no período
```sql
SELECT
  CP.CODIGO,
  CP.DOCUMENTO,
  CP.NOTAFISCAL,
  CP.DATA_PAGO,
  CP.VALOR,
  CP.DESCONTO,
  CP.ACRESCIMO,
  CP.VALORPAGO,
  F.NOME AS FORNECEDOR
FROM C000046 CP
  LEFT JOIN C000009 F ON CP.CODFORNECEDOR = F.CODIGO
WHERE CP.SITUACAO = 2
  AND CP.DATA_PAGO BETWEEN '01.07.2025' AND '31.07.2025'
ORDER BY CP.DATA_PAGO;
```

### Resumo financeiro de pagamentos
```sql
SELECT
  COUNT(CODIGO) AS QTDE_BAIXADOS,
  SUM(VALOR) AS TOTAL_ORIGINAL,
  SUM(ACRESCIMO) AS TOTAL_ACRESCIMO,
  SUM(DESCONTO) AS TOTAL_DESCONTO,
  SUM(VALORPAGO) AS TOTAL_PAGO
FROM C000046
WHERE SITUACAO = 2
  AND DATA_PAGO BETWEEN '01.07.2025' AND '31.07.2025';
```

### Fluxo de pagamentos a vencer (próximos 30 dias)
```sql
SELECT
  CP.DATA_VENCIMENTO,
  F.NOME AS FORNECEDOR,
  CP.DOCUMENTO,
  CP.VALOR
FROM C000046 CP
  LEFT JOIN C000009 F ON CP.CODFORNECEDOR = F.CODIGO
WHERE CP.SITUACAO = 1
  AND CP.DATA_VENCIMENTO BETWEEN CURRENT_DATE AND CURRENT_DATE + 30
ORDER BY CP.DATA_VENCIMENTO;
```
