# C000049 - Contas Receber

> Tabela de contas a receber do sistema Easily ERP. Registra os títulos de recebimento gerados por vendas, crediários e outros documentos a receber de clientes.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código do título |
| CODCLIENTE | VARCHAR(6) | **FK → [[C000007 - Clientes]]** - Cliente devedor |
| CODVENDEDOR | VARCHAR(6) | **FK → [[C000008 - Funcionarios]]** - Vendedor |
| DOCUMENTO | VARCHAR(20) | Número do documento |
| DATA_EMISSAO | TIMESTAMP | Data de emissão |
| DATA_VENCIMENTO | TIMESTAMP | Data de vencimento |
| DATA_PAGO | TIMESTAMP | Data do pagamento |
| VALOR_ORIGINAL | FLOAT | Valor original do título |
| VALOR_ATUAL | FLOAT | Valor atualizado (com juros/multa) |
| VALOR_PAGO | FLOAT | Valor efetivamente pago |
| VALOR_JUROS | FLOAT | Juros cobrados |
| VALOR_MULTA | FLOAT | Multa aplicada |
| DESCONTO | FLOAT | Desconto concedido |
| HISTORICO | BLOB | Histórico/descrição do título |
| TIPO | VARCHAR(10) | Tipo (DUPLICATA, CHEQUE, CREDIARIO, etc.) |
| SITUACAO | INTEGER | Situação (1=Pendente, 2=Baixada, 3=Cancelada) |
| CODBANCO | VARCHAR(6) | Código do banco |
| AGENCIA | VARCHAR(10) | Agência bancária |
| CONTA | VARCHAR(20) | Conta bancária |
| NCHEQUE | VARCHAR(20) | Número do cheque |
| EMISSAO | VARCHAR(50) | Emitente do cheque |
| RECIDO | VARCHAR(50) | Recebedor |
| COMPENSACAO | VARCHAR(50) | Data/identificação da compensação |
| CODLOJA | VARCHAR(6) | Loja/filial |
| CODCAIXA | VARCHAR(6) | **FK → [[C000044 - Caixa]]** - Caixa vinculado |
| CODCONTA | VARCHAR(6) | Conta contábil |
| BANCO_DIGITAL | VARCHAR(10) | Código banco digital |
| PIX_CHAVE | VARCHAR(100) | Chave PIX |
| CODEMPRESA | INTEGER | Código da empresa |
| USUARIO_BAIXA | INTEGER | Usuário que realizou a baixa |

## Relacionamentos

```
C000049.CODCLIENTE  → C000007.CODIGO
C000049.CODVENDEDOR → C000008.CODIGO
C000049.CODCAIXA    → C000044.CODIGO
C000049.CODCONTA    → C000035.CODIGO
```

Títulos gerados por: [[C000048 - Vendas]] (campo MEIO_CREDIARIO)

## Consultas Comuns

### Contas a receber pendentes
```sql
SELECT
  CR.CODIGO,
  CR.DOCUMENTO,
  CR.DATA_EMISSAO,
  CR.DATA_VENCIMENTO,
  CR.VALOR_ORIGINAL,
  CR.VALOR_ATUAL,
  C.NOME AS CLIENTE
FROM C000049 CR
  LEFT JOIN C000007 C ON CR.CODCLIENTE = C.CODIGO
WHERE CR.SITUACAO = 1
ORDER BY CR.DATA_VENCIMENTO;
```

### Títulos vencidos (inadimplência)
```sql
SELECT
  CR.CODIGO,
  CR.DOCUMENTO,
  CR.DATA_VENCIMENTO,
  CAST(CURRENT_DATE - CR.DATA_VENCIMENTO AS INTEGER) AS DIAS_ATRASO,
  CR.VALOR_ORIGINAL,
  CR.VALOR_ATUAL,
  C.NOME AS CLIENTE,
  C.TELEFONE
FROM C000049 CR
  LEFT JOIN C000007 C ON CR.CODCLIENTE = C.CODIGO
WHERE CR.SITUACAO = 1
  AND CR.DATA_VENCIMENTO < CURRENT_DATE
ORDER BY CR.DATA_VENCIMENTO;
```

### Aging de contas a receber (classificação por prazo)
```sql
SELECT
  C.CODIGO,
  C.NOME AS CLIENTE,
  CR.VALOR_ATUAL,
  CASE
    WHEN CR.DATA_VENCIMENTO >= CURRENT_DATE THEN 'A VENCER'
    WHEN CURRENT_DATE - CR.DATA_VENCIMENTO <= 30 THEN '0-30 DIAS'
    WHEN CURRENT_DATE - CR.DATA_VENCIMENTO <= 60 THEN '31-60 DIAS'
    WHEN CURRENT_DATE - CR.DATA_VENCIMENTO <= 90 THEN '61-90 DIAS'
    ELSE 'ACIMA 90 DIAS'
  END AS FAIXA_ATRASO
FROM C000049 CR
  INNER JOIN C000007 C ON CR.CODCLIENTE = C.CODIGO
WHERE CR.SITUACAO = 1
ORDER BY C.NOME, CR.DATA_VENCIMENTO;
```

### Total pendente por cliente
```sql
SELECT
  C.CODIGO,
  C.NOME AS CLIENTE,
  COUNT(CR.CODIGO) AS QTDE_TITULOS,
  SUM(CR.VALOR_ATUAL) AS TOTAL_PENDENTE
FROM C000049 CR
  INNER JOIN C000007 C ON CR.CODCLIENTE = C.CODIGO
WHERE CR.SITUACAO = 1
GROUP BY C.CODIGO, C.NOME
ORDER BY TOTAL_PENDENTE DESC;
```

### Recebimentos realizados no período
```sql
SELECT
  CR.CODIGO,
  CR.DOCUMENTO,
  CR.DATA_PAGO,
  CR.VALOR_ORIGINAL,
  CR.VALOR_JUROS,
  CR.VALOR_MULTA,
  CR.VALOR_PAGO,
  CR.DESCONTO,
  C.NOME AS CLIENTE
FROM C000049 CR
  LEFT JOIN C000007 C ON CR.CODIGO = C.CODIGO
WHERE CR.SITUACAO = 2
  AND CR.DATA_PAGO BETWEEN '01.07.2025' AND '31.07.2025'
ORDER BY CR.DATA_PAGO;
```

### Resumo financeiro de recebimentos
```sql
SELECT
  COUNT(CODIGO) AS QTDE_BAIXADOS,
  SUM(VALOR_ORIGINAL) AS TOTAL_ORIGINAL,
  SUM(VALOR_JUROS) AS TOTAL_JUROS,
  SUM(VALOR_MULTA) AS TOTAL_MULTA,
  SUM(DESCONTO) AS TOTAL_DESCONTO,
  SUM(VALOR_PAGO) AS TOTAL_RECEBIDO
FROM C000049
WHERE SITUACAO = 2
  AND DATA_PAGO BETWEEN '01.07.2025' AND '31.07.2025';
```
