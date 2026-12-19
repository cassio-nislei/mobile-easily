# C000061 - NF Saida

> Tabela de cabeçalho de Notas Fiscais de Saída do sistema Easily ERP. Registra todas as NF-e emitidas para clientes, incluindo dados tributários, transportadora e valores totais.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código da NF |
| NUMERO | VARCHAR(10) | Número da nota fiscal |
| DATA | TIMESTAMP | Data de emissão |
| CODCLIENTE | VARCHAR(6) | **FK → [[C000007 - Clientes]]** - Cliente destinatário |
| CODVENDEDOR | VARCHAR(6) | **FK → [[C000008 - Funcionarios]]** - Vendedor |
| CODTRANSPORTADOR | VARCHAR(6) | **FK → [[C000010 - Transportadoras]]** - Transportadora |
| CFOP | VARCHAR(6) | CFOP da operação |
| TOTAL_NOTA | FLOAT | Valor total da nota |
| VALOR_PRODUTOS | FLOAT | Valor total dos produtos |
| VALOR_DESCONTO | FLOAT | Desconto total |
| VALOR_ACRESCIMO | FLOAT | Acréscimo total |
| VALOR_FRETE | FLOAT | Valor do frete |
| VALOR_SEGURO | FLOAT | Valor do seguro |
| VALOR_OUTRAS_DESP | FLOAT | Outras despesas acessórias |
| BASE_CALCULO | FLOAT | Base de cálculo do ICMS |
| VALOR_ICMS | FLOAT | Valor do ICMS |
| BASE_CALCULO_ST | FLOAT | Base de cálculo ICMS-ST |
| VALOR_ICMS_ST | FLOAT | Valor do ICMS-ST |
| VALOR_IPI | FLOAT | Valor do IPI |
| VALOR_PIS | FLOAT | Valor do PIS |
| VALOR_COFINS | FLOAT | Valor do COFINS |
| SITUACAO | INTEGER | Situação (0=Pendente, 1=Normal, 2=Cancelada) |
| OBSERVACAO | BLOB | Observações da nota |
| HISTORICO | BLOB | Histórico |
| TIPO | VARCHAR(2) | Tipo (NF-e, NFC-e, etc.) |
| CHAVE_ACESSO | VARCHAR(44) | Chave de acesso da NF-e |
| PROTOCOLO | VARCHAR(20) | Protocolo de autorização |
| RECIBO | VARCHAR(20) | Recibo de envio SEFAZ |
| DATA_ENVIO | TIMESTAMP | Data de envio à SEFAZ |
| DATA_AUTORIZACAO | TIMESTAMP | Data de autorização |
| CFOP_INTERNO | VARCHAR(6) | CFOP interno |
| CFOP_EXTERNO | VARCHAR(6) | CFOP externo |
| SERIE | VARCHAR(3) | Série da NF |
| SUBSERIE | VARCHAR(3) | Sub-série |
| MODELO | VARCHAR(2) | Modelo (55=NFe, 65=NFCe) |
| CODLOJA | VARCHAR(6) | Loja/filial |
| CODCAIXA | VARCHAR(6) | **FK → [[C000044 - Caixa]]** - Caixa vinculado |
| CODCONTA | VARCHAR(6) | Conta contábil |
| TRANSPORTADORA_CNPJ | VARCHAR(18) | CNPJ da transportadora |
| TRANSPORTADORA_IE | VARCHAR(15) | IE da transportadora |
| TRANSPORTADORA_NOME | VARCHAR(60) | Razão social transportadora |
| TRANSPORTADORA_ENDERECO | VARCHAR(100) | Endereço transportadora |
| PLACA_VEICULO | VARCHAR(10) | Placa do veículo |
| UF_VEICULO | VARCHAR(2) | UF do veículo |
| QUANTIDADE_VOLUME | FLOAT | Quantidade de volumes |
| ESPECIE_VOLUME | VARCHAR(30) | Espécie dos volumes |
| MARCA_VOLUME | VARCHAR(30) | Marca dos volumes |
| PESO_BRUTO | FLOAT | Peso bruto total |
| PESO_LIQUIDO | FLOAT | Peso líquido total |
| INSCRICAO_ESTADUAL | VARCHAR(15) | IE do emitente |
| CNPJ_EMITENTE | VARCHAR(18) | CNPJ do emitente |
| RAZAO_SOCIAL | VARCHAR(60) | Razão social do emitente |
| ENDERECO_EMITENTE | VARCHAR(100) | Endereço do emitente |
| CFOP_CONSUMO_FINAL | VARCHAR(6) | CFOP para consumo final |
| FINALIDADE | VARCHAR(1) | Finalidade (0=Normal, 1=Complementar, 2=Devolução) |
| INFO_ADICIONAL | BLOB | Informações adicionais |
| PEDIDO_COMPRA | VARCHAR(20) | Nº pedido de compra do cliente |
| DESCONTO_TX | FLOAT | Desconto percentual |
| CODEMPRESA | INTEGER | Código da empresa |
| NOTA_CANCELADA | INTEGER | Flag cancelamento |
| JUSTIFICATIVA_CANCEL | BLOB | Justificativa do cancelamento |
| AMBIENTE | INTEGER | Ambiente (1=Produção, 2=Homologação) |
| TIPO_EMISSAO | INTEGER | Tipo emissão (1=Normal, 2=Contingência) |
| FINALIDADE_NFE | INTEGER | Finalidade (1=Normal, 2=Compl. ICMS, 3=Compl. Preço, 4=Devolução) |

## Relacionamentos

```
C000061.CODCLIENTE       → C000007.CODIGO
C000061.CODVENDEDOR      → C000008.CODIGO
C000061.CODTRANSPORTADOR → C000010.CODIGO
C000061.CODCAIXA         → C000044.CODIGO
```

Itens vinculados em: [[C000062 - NF Saida Itens]] (detalhamento de produtos da NF)
CFOP referência: [[C000032 - CFOP]]

## Consultas Comuns

### Listar notas fiscais do período
```sql
SELECT
  NF.CODIGO,
  NF.NUMERO,
  NF.DATA,
  NF.SERIE,
  NF.MODELO,
  C.NOME AS CLIENTE,
  NF.CFOP,
  NF.TOTAL_NOTA,
  NF.SITUACAO,
  CASE NF.SITUACAO
    WHEN 0 THEN 'Pendente'
    WHEN 1 THEN 'Normal'
    WHEN 2 THEN 'Cancelada'
  END AS STATUS
FROM C000061 NF
  LEFT JOIN C000007 C ON NF.CODCLIENTE = C.CODIGO
WHERE NF.DATA BETWEEN '01.07.2025' AND '31.07.2025'
ORDER BY NF.DATA, NF.NUMERO;
```

### Itens detalhados de uma NF
```sql
SELECT
  NF.NUMERO AS NF,
  NF.DATA,
  C.NOME AS CLIENTE,
  I.CODPRODUTO,
  P.PRODUTO,
  I.QUANTIDADE,
  I.PRECO_UNITARIO,
  I.DESCONTO AS DESCONTO_ITEM,
  I.SUBTOTAL,
  I.BASE_ICMS,
  I.ALIQUOTA_ICMS,
  I.VALOR_ICMS,
  I.CFOP AS CFOP_ITEM
FROM C000061 NF
  INNER JOIN C000062 I ON NF.CODIGO = I.CODNF
  INNER JOIN C000025 P ON I.CODPRODUTO = P.CODIGO
  LEFT JOIN C000007 C ON NF.CODCLIENTE = C.CODIGO
WHERE NF.CODIGO = '000001'
ORDER I.QUANTIDADE;
```

### NF por cliente
```sql
SELECT
  C.CODIGO,
  C.NOME AS CLIENTE,
  COUNT(NF.CODIGO) AS QTDE_NFS,
  SUM(NF.TOTAL_NOTA) AS TOTAL_COMPRAS
FROM C000061 NF
  INNER JOIN C000007 C ON NF.CODCLIENTE = C.CODIGO
WHERE NF.DATA BETWEEN '01.01.2025' AND '31.12.2025'
  AND NF.SITUACAO = 1
GROUP BY C.CODIGO, C.NOME
ORDER BY TOTAL_COMPRAS DESC;
```

### Resumo tributário do período
```sql
SELECT
  NF.CFOP,
  COUNT(NF.CODIGO) AS QTDE_NFS,
  SUM(NF.VALOR_PRODUTOS) AS TOTAL_PRODUTOS,
  SUM(NF.BASE_CALCULO) AS TOTAL_BASE_ICMS,
  SUM(NF.VALOR_ICMS) AS TOTAL_ICMS,
  SUM(NF.VALOR_ICMS_ST) AS TOTAL_ICMS_ST,
  SUM(NF.VALOR_IPI) AS TOTAL_IPI,
  SUM(NF.VALOR_PIS) AS TOTAL_PIS,
  SUM(NF.VALOR_COFINS) AS TOTAL_COFINS,
  SUM(NF.TOTAL_NOTA) AS TOTAL_NOTAS
FROM C000061 NF
WHERE NF.DATA BETWEEN '01.07.2025' AND '31.07.2025'
  AND NF.SITUACAO = 1
GROUP BY NF.CFOP
ORDER BY TOTAL_NOTAS DESC;
```

### Notas canceladas
```sql
SELECT
  NF.CODIGO,
  NF.NUMERO,
  NF.DATA,
  NF.SERIE,
  C.NOME AS CLIENTE,
  NF.TOTAL_NOTA,
  NF.JUSTIFICATIVA_CANCEL
FROM C000061 NF
  LEFT JOIN C000007 C ON NF.CODIGO = C.CODIGO
WHERE NF.SITUACAO = 2
  AND NF.DATA BETWEEN '01.07.2025' AND '31.07.2025'
ORDER BY NF.DATA DESC;
```

### NF aguardando envio (pendentes)
```sql
SELECT
  NF.CODIGO,
  NF.NUMERO,
  NF.DATA,
  NF.MODELO,
  NF.SERIE,
  C.NOME AS CLIENTE,
  NF.TOTAL_NOTA
FROM C000061 NF
  LEFT JOIN C000007 C ON NF.CODCLIENTE = C.CODIGO
WHERE NF.SITUACAO = 0
ORDER BY NF.DATA;
```

### Resumo de frete por transportadora
```sql
SELECT
  T.CODIGO,
  T.NOME AS TRANSPORTADORA,
  COUNT(NF.CODIGO) AS QTDE_NFS,
  SUM(NF.VALOR_FRETE) AS TOTAL_FRETE,
  SUM(NF.PESO_BRUTO) AS TOTAL_PESO,
  SUM(NF.QUANTIDADE_VOLUME) AS TOTAL_VOLUME
FROM C000061 NF
  INNER JOIN C000010 T ON NF.CODTRANSPORTADOR = T.CODIGO
WHERE NF.DATA BETWEEN '01.07.2025' AND '31.07.2025'
  AND NF.SITUACAO = 1
GROUP BY T.CODIGO, T.NOME
ORDER BY TOTAL_FRETE DESC;
```
