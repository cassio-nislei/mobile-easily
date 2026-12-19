# 🥩 Módulo de Abate e Embarque (Indústria de Carnes)

> Documentação das tabelas e consultas do módulo de processamento de carnes do Easily ERP.

---

## 📋 Tabelas do Módulo

### DESOSSA - Produção/Desossa
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | INTEGER | **PK** |
| DATAATUAL | DATE | Data atual do registro |
| DATAEMISSAO | DATE | Data de emissão |
| CODIGOPRODUTO | VARCHAR(6) | **FK → [[C000025 - Produtos]]** |
| TURNO | INTEGER | **FK → TURNO** |
| QTDEPC | INTEGER | Quantidade peças |
| QTDECX | INTEGER | Quantidade caixas |
| QTDEKG | FLOAT | Quantidade quilos |
| LOTE | VARCHAR(6) | Lote |
| STATUS | INTEGER | Status |

### EMBARQUE - Expedição/Embarque
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | CODIGO | **PK** |
| CODPEDIDO | VARCHAR(6) | Código do pedido |
| ROMANEIO | VARCHAR(20) | Número do romaneio |
| PLACA | VARCHAR(8) | Placa do veículo |
| DATAEMISSAO | DATE | Data de emissão |
| DATAVENCIMETO | DATE | Data de vencimento |
| CODIGOPRODUTO | VARCHAR(6) | **FK → [[C000025 - Produtos]]** |
| CODIGOCLIENTE | VARCHAR(6) | **FK → [[C000007 - Clientes]]** |
| QTDEPC | INTEGER | Quantidade peças |
| QTDECX | INTEGER | Quantidade caixas |
| QTDEKG | FLOAT | Quantidade quilos |
| TIPOLANCAMENTO | CHAR(1) | Tipo de lançamento |
| GTINFRIGO | VARCHAR(40) | GTIN Frigorífico |
| VALOR | VALOR | Valor unitário |
| RASTREIA | RASTREIA | Rastreabilidade |
| STATUS | CHAR(1) | Status |
| SETOR | CODSETOR | Setor |
| TIPO | CASSIFICADO | Classificação |
| COD_PRODUTO | CODIGO | Código produto (ref) |
| MARCA | STATUS | Marca |

### EMBARQUECX - Embarque Caixas
> Estrutura idêntica a EMBARQUE, para controle de caixas.

### PAGAMENTO - Pagamento de Abate
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | INTEGER | **PK** |
| DATAABATE | DATE | Data do abate |
| QTDE | INTEGER | Quantidade |
| DESCRICAO | VARCHAR(30) | Descrição (tipo de animal) |
| PESO | DOUBLE PRECISION | Peso |
| TOTAL | FLOAT | Valor total |
| PESOT | DOUBLE PRECISION | Peso total |
| CODFORNECEDOR | VARCHAR(6) | **FK → [[C000009 - Fornecedores]]** |
| DSC_FUNRURAL | INTEGER | Desconto Funrural |

### CADANIMAL - Cadastro de Animais
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | INTEGER | **PK** |
| SIGLA | VARCHAR(2) | Sigla |
| DESCRICAO | VARCHAR(30) | Descrição (ex: BOI GORDO, VACA) |
| SEXO | INTEGER | Sexo |
| CONTMOV | INTEGER | Controle movimentação |

### ROMANEIO - Romaneio de Abate
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CHAVE | INTEGER | **PK** |
| LOTE | VARCHAR(6) | Lote |
| CDFAZENDA | CDCONTRATO | Código fazenda/contrato |
| CONTABIL | VARCHAR(8) | Controle contábil |
| DATA | DATAS | Data |
| STATUS | INTEGER | Status |
| CODFORNECEDOR | INTEGER | **FK → [[C000009 - Fornecedores]]** |
| SEQ1 | INTEGER | Sequência |

### AUXROMANEIO - Auxiliar Romaneio
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CHAVE | INTEGER | **PK** |
| CODIGO | INTEGER | Código |
| LOTE | VARCHAR(6) | Lote |
| CODFORNECEDOR | INTEGER | **FK → [[C000009 - Fornecedores]]** |
| SEQ1 | INTEGER | Sequência |

### DESCROMA - Descontos do Romaneio
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | INTEGER | **PK** |
| ACEITE | CHAR(1) | Aceite |
| CONTRATO | INTEGER | Contrato |
| HISTORICO | VARCHAR(200) | Histórico |
| VALOR | FLOAT | Valor do desconto |
| DOCUMENTO | VENDA | Documento |

### TURNO - Turnos de Trabalho
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | CODIGO | **PK** |
| DESCRICAO | NOME | Descrição (PRIMEIRO TURNO, SEGUNDO TURNO, etc.) |

### PROD_ENT - Entrada de Produtos (Balança)
| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** |
| CODFORNEC | VARCHAR(6) | **FK → [[C000009 - Fornecedores]]** |
| DATA | DATE | Data |
| HORA | TIME | Hora |
| DESC | VARCHAR | Descrição do produto |
| PC | INTEGER | Peças |
| QTDE | FLOAT | Quantidade (kg) |
| VL_ENTRADA | FLOAT | Valor de entrada |

### RELATORIODES - Relatório de Desossa
| Campo | Tipo | Descrição |
|-------|------|-----------|
| DESCRICAO | VARCHAR | Descrição do produto |
| TOTALPC | FLOAT | Total peças |
| TOTALCX | FLOAT | Total caixas |
| TOTALKG | FLOAT | Total quilos |
| TURNO | VARCHAR | Turno |
| STATUS | INTEGER | Status |
| DATA | DATE | Data |

---

## 🔗 Mapa de Relacionamentos

```
DESOSSA
  ├─→ C000025 (Produto)      via CODIGOPRODUTO
  └─→ TURNO (Turno)          via TURNO

EMBARQUE
  ├─→ C000025 (Produto)      via CODIGOPRODUTO
  ├─→ C000007 (Cliente)      via CODIGOCLIENTE
  └─→ C000017 (Grupo)        via C000025.CODGRUPO

PAGAMENTO
  └─→ C000009 (Fornecedor)   via CODFORNECEDOR

ROMANEIO
  └─→ C000009 (Fornecedor)   via CODFORNECEDOR

CADANIMAL
  └─→ vw_abates (View)       via CODPRODUTO

PROD_ENT
  └─→ C000009 (Fornecedor)   via CODFORNEC
```

---

## 🗃️ Views Principais

### vw_abates - Visão de Abates
```sql
-- Usada no UconsultaAbate
SELECT
  vw_abates.DATA,
  vw_abates.LOTE,
  vw_abates.NOME,
  vw_abates.ANIMAIS,
  vw_abates.KILOS,
  vw_abates.ARR,
  vw_abates.MEDIA,
  vw_abates.CODPRODUTO,
  CADANIMAL.DESCRICAO
FROM vw_abates
  INNER JOIN CADANIMAL ON (CADANIMAL.CODIGO = vw_abates.CODPRODUTO)
```

### vw_abatesf - Visão de Abates Filtrada
> Utilizada para abates com filtros adicionais.

---

## 🗄️ Stored Procedures

### CONSULTAABATE - Consulta de Abate
```sql
-- Parâmetros: DATA1 DATE, DATA2 DATE
-- Retorna: DATAABATE, CODCOMPRA, LOTE, SEQ, HORAINI, HORAFIM,
--          PESOT, TOTAL, PESO, MEDIA, QTDE, PESODESC, DESCRICAO,
--          CODIGO, DFE
SELECT * FROM CONSULTAABATE(:DATA1, :DATA2);
```

### CONSULTAABATECONTRATO - Abate por Contrato
```sql
-- Parâmetros: CONTRATO INTEGER
-- Retorna campos similares ao CONSULTAABATE
SELECT * FROM CONSULTAABATECONTRATO(:CONTRATO);
```

### PRC_REL_PGTO_ROMA - Relatório Pagamento Romaneio
```sql
-- Parâmetros: DATAI DATE, DATAF DATE
-- Retorna: DATAABATE, DTVENCIMENTO, CODFORNECEDOR, FAZENDA,
--          PECUARISTA, DESC_FUNRURAL, VALOR_FUNRURAL,
--          LOTE, QTDE, PESO, TOTAL, MEDIA, ABATIDO, HORAINI, HORAFIM,
--          CONTRATO, DSC_FUNRURAL
SELECT * FROM PRC_REL_PGTO_ROMA(:DATAI, :DATAF);
```

### PRC_RELACAO_PGTO_ROMA - Relação Pagamento Romaneio
```sql
-- Similar ao PRC_REL_PGTO_ROMA com campos adicionais
SELECT * FROM PRC_RELACAO_PGTO_ROMA(:DATAI, :DATAF);
```

### PRC_CLIENTER - Clientes por Romaneio
```sql
-- Retorna clientes que possuem romaneios
SELECT * FROM PRC_CLIENTER;
```

### PRC_ESCALA_MOD5 - Escala de Abate
```sql
-- Escala de abate módulo 5
SELECT * FROM PRC_ESCALA_MOD5;
```

### PRC_ESCALAPREABATE_MOD5 - Escala Pré-Abate
```sql
-- Escala pré-abate módulo 5
SELECT * FROM PRC_ESCALAPREABATE_MOD5;
```

### PR_RASTREIA - Rastreabilidade
```sql
-- Parâmetros: DATAI DATE, DATAF DATE
-- Retorna: CLIENTE, PRODUTOR, BOI, BANDA, PESO_VENDA, PESO_COMPRA,
--          DIFERENCA_PESO, DATA_COMPRA, DATA_VENDA, LUCRO, RESULTADO
SELECT * FROM PR_RASTREIA(:DATAI, :DATAF);
```

### PR_RASTREIACLI - Rastreabilidade por Cliente
```sql
-- Parâmetros: DATAI DATE, DATAF DATE, CODCLI VARCHAR(6)
-- Mesmos campos do PR_RASTREIA filtrado por cliente
SELECT * FROM PR_RASTREIACLI(:DATAI, :DATAF, :CODCLI);
```

---

## 📊 Consultas Comuns (extraídas do código)

### 1. Relatório Geral de Abate por Animal
```sql
-- Fonte: lista_Contratos.pas → FConsultaAbate.qrCONSULTAGERAL
SELECT
  vw_abates.DATA,
  vw_abates.LOTE,
  vw_abates.NOME,
  vw_abates.ANIMAIS,
  vw_abates.KILOS,
  vw_abates.ARR,
  vw_abates.MEDIA,
  CADANIMAL.DESCRICAO
FROM vw_abates
  INNER JOIN CADANIMAL ON (CADANIMAL.CODIGO = vw_abates.CODPRODUTO)
WHERE DATA >= :data1 AND DATA <= :data2
ORDER BY DESCRICAO;
-- Relatório: f000212.fr3
```

### 2. Relatório Geral de Abate por Lote
```sql
-- Mesma query, ordenação por LOTE
SELECT
  vw_abates.DATA,
  vw_abates.LOTE,
  vw_abates.NOME,
  vw_abates.ANIMAIS,
  vw_abates.KILOS,
  vw_abates.ARR,
  vw_abates.MEDIA,
  CADANIMAL.DESCRICAO
FROM vw_abates
  INNER JOIN CADANIMAL ON (CADANIMAL.CODIGO = vw_abates.CODPRODUTO)
WHERE DATA >= :data1 AND DATA <= :data2
ORDER BY LOTE;
-- Relatório: f000214.fr3
```

### 3. Relatório de Abate por Data
```sql
-- Mesma query, ordenação por DATA
SELECT
  vw_abates.DATA,
  vw_abates.LOTE,
  vw_abates.NOME,
  vw_abates.ANIMAIS,
  vw_abates.KILOS,
  vw_abates.ARR,
  vw_abates.MEDIA,
  CADANIMAL.DESCRICAO
FROM vw_abates
  INNER JOIN CADANIMAL ON (CADANIMAL.CODIGO = vw_abates.CODPRODUTO)
WHERE DATA >= :data1 AND DATA <= :data2
ORDER BY DATA;
-- Relatório: f000213.fr3
```

### 4. Relatório de Abate por Animal (com filtro)
```sql
-- Com filtro por descrição do animal
SELECT
  vw_abates.DATA,
  vw_abates.LOTE,
  vw_abates.NOME,
  vw_abates.ANIMAIS,
  vw_abates.KILOS,
  vw_abates.ARR,
  vw_abates.MEDIA,
  CADANIMAL.DESCRICAO
FROM vw_abates
  INNER JOIN CADANIMAL ON (CADANIMAL.CODIGO = vw_abates.CODPRODUTO)
WHERE CADANIMAL.DESCRICAO LIKE UPPER('%TEXTO%')
  AND DATA >= :data1 AND DATA <= :data2
ORDER BY DESCRICAO;
-- Relatório: f000212.fr3
```

### 5. Entradas e Saídas por Período (Resumo Movimentação)
```sql
-- DESOSSA: Produção
SELECT
  D.CODIGOPRODUTO,
  C000025.PRODUTO,
  SUM(D.QTDEKG) AS PRODUZIDO,
  COALESCE(SUM(C000025.PRECOCUSTO * D.QTDEKG), 0) AS CUSTO
FROM C000025
  INNER JOIN DESOSSA D ON (D.CODIGOPRODUTO = C000025.CODIGO)
WHERE D.DATAEMISSAO BETWEEN :DATAI AND :DATAF
GROUP BY D.CODIGOPRODUTO, C000025.PRODUTO;

-- EMBARQUE: Vendas/Expedição
SELECT
  E.CODIGOPRODUTO,
  C000025.PRODUTO,
  C000025.CODGRUPO,
  C000017.GRUPO,
  SUM(E.QTDEKG) AS VENDIDO,
  SUM(E.VALOR * E.QTDEKG) AS VALOR,
  AVG(E.VALOR) AS MEDIA
FROM C000025
  INNER JOIN EMBARQUE E ON (E.CODIGOPRODUTO = C000025.CODIGO)
  INNER JOIN C000017 ON (C000017.CODIGO = C000025.CODGRUPO)
WHERE E.DATAEMISSAO BETWEEN :DATAI AND :DATAF
GROUP BY E.CODIGOPRODUTO, C000025.PRODUTO, C000025.CODGRUPO, C000017.GRUPO
ORDER BY C000017.GRUPO, C000025.PRODUTO;

-- PAGAMENTO: Abate
SELECT
  P.DESCRICAO,
  SUM(P.QTDE) AS QTDE,
  SUM(P.PESO) AS PESO,
  SUM(P.TOTAL) / SUM(P.PESO) AS MEDIA,
  SUM(P.TOTAL) AS TOTAL
FROM PAGAMENTO P
WHERE P.DATAABATE BETWEEN :DATAI AND :DATAF
GROUP BY P.DESCRICAO;
-- Relatório: Resumo_Mov.fr3
```

### 6. Vendas por Cidade (Embarque)
```sql
-- Fonte: lista_venda2.pas → qrVendaPorCidade
SELECT
  C000007.NOME,
  C000007.CIDADE,
  E.CODIGOPRODUTO,
  C000025.PRODUTO,
  C000025.CODGRUPO,
  C000017.GRUPO,
  SUM(E.QTDEKG) AS VENDIDO,
  SUM(E.QTDEKG * E.VALOR) AS VALOR,
  SUM(E.QTDEKG * E.VALOR) / SUM(E.QTDEKG) AS MEDIA
FROM C000025
  INNER JOIN EMBARQUE E ON (E.CODIGOPRODUTO = C000025.CODIGO)
  INNER JOIN C000017 ON (C000017.CODIGO = C000025.CODGRUPO)
  INNER JOIN C000007 ON (C000007.CODIGO = E.CODIGOCLIENTE)
WHERE E.DATAEMISSAO >= :DATAI AND E.DATAEMISSAO <= :DATAF
GROUP BY C000007.NOME, C000007.CIDADE, E.CODIGOPRODUTO,
         C000025.PRODUTO, C000025.CODGRUPO, C000017.GRUPO
ORDER BY C000007.CIDADE, C000007.NOME;
-- Relatório: Resumo_ExperdicaoOrc.fr3
```

### 7. Vendas Agrupadas por Cidade
```sql
-- Sem o nome do cliente, apenas cidade
SELECT
  C000007.CIDADE,
  E.CODIGOPRODUTO,
  C000025.PRODUTO,
  C000025.CODGRUPO,
  C000017.GRUPO,
  SUM(E.QTDEKG) AS VENDIDO,
  SUM(E.QTDEKG * E.VALOR) AS VALOR,
  SUM(E.QTDEKG * E.VALOR) / SUM(E.QTDEKG) AS MEDIA
FROM C000025
  INNER JOIN EMBARQUE E ON (E.CODIGOPRODUTO = C000025.CODIGO)
  INNER JOIN C000017 ON (C000017.CODIGO = C000025.CODGRUPO)
  INNER JOIN C000007 ON (C000007.CODIGO = E.CODIGOCLIENTE)
WHERE E.DATAEMISSAO >= :DATAI AND E.DATAEMISSAO <= :DATAF
GROUP BY C000007.CIDADE, E.CODIGOPRODUTO, C000025.PRODUTO,
         C000025.CODGRUPO, C000017.GRUPO
ORDER BY C000007.CIDADE;
-- Relatório: RESUMO_DE_VENDAS_CIDADES.fr3
```

### 8. Rastreabilidade por Cliente
```sql
-- Via stored procedure
SELECT * FROM PR_RASTREIA(:DATAI, :DATAF)
WHERE CLIENTE LIKE '%NOME_CLIENTE%';
-- Relatório: RastreiaCarcacaVenda.fr3
```

### 9. Relatório de Desossa - Produção (Agrupado)
```sql
-- Fonte: lista_produto2.pas
SELECT
  DESCRICAO,
  SUM(TOTALPC) AS PECAS,
  SUM(TOTALCX) AS CAIXAS,
  SUM(TOTALKG) AS KILOS,
  SUM(TOTALKG) / SUM(TOTALPC) AS MEDIA,
  TURNO,
  STATUS,
  (SELECT MIN(DATA) FROM RELATORIODES
   WHERE DATA >= :DATAI AND DATA <= :DATAF
   AND TURNO <> 'REPROCESSO') AS MINIMO,
  (SELECT MAX(DATA) FROM RELATORIODES
   WHERE DATA >= :DATAI AND DATA <= :DATAF
   AND TURNO <> 'REPROCESSO') AS MAXIMA
FROM RELATORIODES
WHERE DATA >= :DATAI AND DATA <= :DATAF
  AND TURNO <> 'REPROCESSO'
GROUP BY DESCRICAO, TURNO, STATUS
ORDER BY DESCRICAO;
-- Relatório: miudos.fr3
```

### 10. Relatório de Desossa - Detalhado
```sql
-- Fonte: lista_produto2.pas (modo 0: agrupado)
SELECT
  D.CODIGOPRODUTO,
  C000025.PRODUTO,
  SUM(D.QTDEPC) AS QTDEPC,
  SUM(D.QTDECX) AS QTDECX,
  CAST(SUM(D.QTDEKG) AS FLOAT) AS QTDEKG,
  D.DATAATUAL,
  D.DATAEMISSAO,
  T.DESCRICAO AS TURNO,
  D.STATUS,
  D.LOTE
FROM DESOSSA D
  INNER JOIN C000025 ON (C000025.CODIGO = D.CODIGOPRODUTO)
  INNER JOIN TURNO T ON (T.CODIGO = D.TURNO)
WHERE D.DATAEMISSAO >= :DATAI AND D.DATAEMISSAO <= :DATAF
  AND T.DESCRICAO <> 'REPROCESSO'
GROUP BY D.CODIGOPRODUTO, C000025.PRODUTO, D.DATAEMISSAO,
         D.DATAATUAL, T.DESCRICAO, D.STATUS, D.LOTE
ORDER BY C000025.PRODUTO, D.DATAEMISSAO, T.DESCRICAO, D.STATUS;
-- Relatórios: desossaDetahado.fr3, desossaDetahadoP.fr3, desossaDetahadoL.fr3
```

### 11. Entradas por Romaneio (Parâmetros)
```sql
-- Fonte: lista_venda2.pas → qrEnt_Rom (usando parâmetros)
SELECT * FROM PRC_REL_PGTO_ROMA(:DATAI, :DATAF);
```

### 12. Pagamento de Abate com Funrural
```sql
-- Fonte: lista_venda2.pas → qrabate
-- Com Funrural (config FUNRURAL = 'S')
SELECT
  P.DESCRICAO,
  SUM(P.QTDE) AS QTDE,
  SUM(P.PESO) AS PESO,
  SUM(P.TOTAL * (1 - :PFUNRURAL/100)) / SUM(P.PESO) AS MEDIA,
  SUM(P.TOTAL * (1 - :PFUNRURAL/100)) AS TOTAL
FROM PAGAMENTO P
WHERE P.DATAABATE BETWEEN :DATAI AND :DATAF
GROUP BY P.DESCRICAO;

-- Sem Funrural
SELECT
  P.DESCRICAO,
  SUM(P.QTDE) AS QTDE,
  SUM(P.PESO) AS PESO,
  SUM(P.TOTAL) / SUM(P.PESO) AS MEDIA,
  SUM(P.TOTAL) AS TOTAL
FROM PAGAMENTO P
WHERE P.DATAABATE BETWEEN :DATAI AND :DATAF
GROUP BY P.DESCRICAO;
```

### 13. Entrada de Produtos (Balança/PROD_ENT)
```sql
-- Fonte: lista_Prod_Ent.pas
SELECT
  PE."DESC" AS PRODUTO,
  SUM(PE.PC) AS QTDE,
  SUM(PE.QTDE) AS PESO,
  SUM(PE.VL_ENTRADA) / SUM(PE.QTDE) AS MEDIA,
  SUM(PE.VL_ENTRADA) AS TOTAL
FROM PROD_ENT PE
WHERE PE.DATA BETWEEN :DATAI AND :DATAF
GROUP BY PE."DESC";
```

### 14. Liberação de Estoque de Carcaça
```sql
-- Fonte: lista_produto2.pas (UPDATE!)
-- ATENÇÃO: Operação de escrita!
UPDATE ROMANEIO SET STATUS = 0 WHERE STATUS > 0;
-- Opcional: com filtro de fornecedor
UPDATE ROMANEIO SET STATUS = 0 WHERE STATUS > 0 AND CODFORNECEDOR = '000001';
```

---

## 📁 Relatórios FastReport (.fr3)

| Relatório | Descrição |
|-----------|-----------|
| f000212.fr3 | Abate geral por animal |
| f000213.fr3 | Abate por data |
| f000214.fr3 | Abate por lote |
| f000216Pec.fr3 | Abate por pecuarista |
| f00raap.fr3 | Relatório abate |
| F000225.fr3 | Resumo contratos |
| F000229.fr3 | Vencimentos romaneios |
| f000230.fr3 | Pagamento romaneio |
| f000231.fr3 | Detalhe pagamento |
| R000212.fr3 | Relatório 000212 |
| M000005.fr3 | Resumo movimentação |
| Resumo_Mov.fr3 | Resumo movimentação geral |
| Resumo_Movd.fr3 | Resumo movimentação detalhado |
| Resumo_Movdg.fr3 | Resumo movimentação grupo |
| Resumo_ExperdicaoOrc.fr3 | Vendas por cidade |
| RESUMO_DE_VENDAS_CIDADES.fr3 | Vendas agrupadas cidades |
| fxdesossaEP.fr3 | Desossa e produção |
| miudos.fr3 | Relatório miudos/desossa |
| desossaDetahado.fr3 | Desossa detalhada |
| desossaDetahadoP.fr3 | Desossa detalhada por peça |
| desossaDetahadoL.fr3 | Desossa detalhada por lote |
| RastreiaCarcacaVenda.fr3 | Rastreabilidade carcaça |
| EstCarcaca.fr3 | Estoque de carcaça |
