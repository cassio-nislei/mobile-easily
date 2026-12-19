# C000048 - Vendas

> Tabela de cabeçalho de vendas do sistema Easily ERP. Registra cada operação de venda realizada no PDV, incluindo dados do cliente, vendedor, valores e formas de pagamento.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código da venda |
| DATA | TIMESTAMP | Data e hora da venda |
| CODCLIENTE | VARCHAR(6) | **FK → [[C000007 - Clientes]]** - Cliente |
| CODVENDEDOR | VARCHAR(6) | **FK → [[C000008 - Funcionarios]]** - Vendedor |
| CODCAIXA | VARCHAR(6) | **FK → [[C000044 - Caixa]]** - Caixa/movimento |
| CODLOJA | VARCHAR(6) | Loja/filial da venda |
| TOTAL | FLOAT | Valor total da venda |
| DESCONTO | FLOAT | Desconto aplicado |
| ACRESCIMO | FLOAT | Acréscimo aplicado |
| SUBTOTAL | FLOAT | Subtotal (TOTAL - DESCONTO + ACRESCIMO) |
| MEIO_DINHEIRO | FLOAT | Valor pago em dinheiro |
| MEIO_CHEQUEAV | FLOAT | Valor pago em cheque à vista |
| MEIO_CHEQUEAP | FLOAT | Valor pago em cheque à prazo |
| MEIO_CARTAOCRED | FLOAT | Valor pago em cartão de crédito |
| MEIO_CARTAODEB | FLOAT | Valor pago em cartão de débito |
| MEIO_CREDIARIO | FLOAT | Valor em crediário (a receber) |
| MEIO_CONVENIO | FLOAT | Valor em convênio |
| MEIO_FINANCEIRA | FLOAT | Valor via financeira |
| MEIO_PIX | FLOAT | Valor pago via PIX |
| SITUACAO | INTEGER | Situação (1=Ativa, 2=Cancelada) |
| CFOP | VARCHAR(6) | CFOP da operação |
| NUMERONOTA | VARCHAR(10) | Número da NF vinculada |
| CODTRANSPORTADOR | VARCHAR(6) | Transportador |
| TIPO | VARCHAR(1) | Tipo da venda (V=Venda, D=Devolução) |
| OBSERVACAO | BLOB | Observações da venda |
| HISTORICO | BLOB | Histórico/descrição |
| DESCONTOTXT | FLOAT | Desconto percentual |
| CUPOM_FISCAL | INTEGER | Número do cupom fiscal |
| HORA | TIMESTAMP | Hora da venda |
| CODUSUARIO | INTEGER | Código do usuário do sistema |
| CODEMPRESA | INTEGER | Código da empresa |
| BANCODIGITAL | INTEGER | Código banco digital |
| CODTELA | VARCHAR(6) | Tela de origem |

## Relacionamentos

```
C000048.CODCLIENTE     → C000007.CODIGO
C000048.CODVENDEDOR    → C000008.CODIGO
C000048.CODCAIXA       → C000044.CODIGO
C000048.CODLOJA        → C000044.CODLOJA
C000048.CODTRANSPORTADOR → C000010.CODIGO
```

Itens vinculados em: [[C000049 - Contas Receber]] (crediário gerado pela venda)

## Consultas Comuns

### Vendas do dia atual
```sql
SELECT
  V.CODIGO,
  V.DATA,
  C.NOME AS CLIENTE,
  F.NOME AS VENDEDOR,
  V.TOTAL,
  V.DESCONTO,
  V.ACRESCIMO,
  (V.TOTAL - V.DESCONTO + V.ACRESCIMO) AS VALOR_FINAL
FROM C000048 V
  LEFT JOIN C000007 C ON V.CODCLIENTE = C.CODIGO
  LEFT JOIN C000008 F ON V.CODVENDEDOR = F.CODIGO
WHERE V.DATA = CURRENT_DATE
  AND V.SITUACAO = 1
ORDER BY V.DATA DESC;
```

### Vendas por vendedor no período
```sql
SELECT
  F.CODIGO,
  F.NOME AS VENDEDOR,
  COUNT(V.CODIGO) AS QTDE_VENDAS,
  SUM(V.TOTAL) AS TOTAL_VENDAS,
  AVG(V.TOTAL) AS TICKET_MEDIO
FROM C000048 V
  INNER JOIN C000008 F ON V.CODVENDEDOR = F.CODIGO
WHERE V.DATA BETWEEN '01.07.2025' AND '31.07.2025'
  AND V.SITUACAO = 1
GROUP BY F.CODIGO, F.NOME
ORDER BY TOTAL_VENDAS DESC;
```

### Resumo por formas de pagamento
```sql
SELECT
  V.CODIGO,
  V.DATA,
  V.MEIO_DINHEIRO,
  V.MEIO_CHEQUEAV,
  V.MEIO_CHEQUEAP,
  V.MEIO_CARTAOCRED,
  V.MEIO_CARTAODEB,
  V.MEIO_CREDIARIO,
  V.MEIO_CONVENIO,
  V.MEIO_FINANCEIRA,
  V.MEIO_PIX,
  V.TOTAL
FROM C000048 V
WHERE V.DATA BETWEEN '01.07.2025' AND '31.07.2025'
  AND V.SITUACAO = 1
ORDER BY V.DATA;
```

### Totais consolidados por forma de pagamento
```sql
SELECT
  SUM(MEIO_DINHEIRO) AS TOTAL_DINHEIRO,
  SUM(MEIO_CHEQUEAV) AS TOTAL_CHEQUE_AV,
  SUM(MEIO_CHEQUEAP) AS TOTAL_CHEQUE_AP,
  SUM(MEIO_CARTAOCRED) AS TOTAL_CARTAO_CREDITO,
  SUM(MEIO_CARTAODEB) AS TOTAL_CARTAO_DEBITO,
  SUM(MEIO_CREDIARIO) AS TOTAL_CREDIARIO,
  SUM(MEIO_CONVENIO) AS TOTAL_CONVENIO,
  SUM(MEIO_FINANCEIRA) AS TOTAL_FINANCEIRA,
  SUM(MEIO_PIX) AS TOTAL_PIX,
  SUM(TOTAL) AS TOTAL_GERAL,
  COUNT(CODIGO) AS QTDE_VENDAS
FROM C000048
WHERE DATA BETWEEN '01.07.2025' AND '31.07.2025'
  AND SITUACAO = 1;
```

### Vendas canceladas no período
```sql
SELECT
  V.CODIGO,
  V.DATA,
  C.NOME AS CLIENTE,
  F.NOME AS VENDEDOR,
  V.TOTAL
FROM C000048 V
  LEFT JOIN C000007 C ON V.CODCLIENTE = C.CODIGO
  LEFT JOIN C000008 F ON V.CODVENDEDOR = F.CODIGO
WHERE V.DATA BETWEEN '01.07.2025' AND '31.07.2025'
  AND V.SITUACAO = 2
ORDER BY V.DATA DESC;
```

### Vendas com crediário pendente
```sql
SELECT
  V.CODIGO,
  V.DATA,
  C.NOME AS CLIENTE,
  C.TELEFONE,
  V.MEIO_CREDIARIO,
  V.TOTAL
FROM C000048 V
  INNER JOIN C000007 C ON V.CODCLIENTE = C.CODIGO
WHERE V.MEIO_CREDIARIO > 0
  AND V.SITUACAO = 1
ORDER BY V.DATA DESC;
```
