# C000007 - Clientes

> Tabela principal de cadastro de clientes do Easily ERP. Contém dados cadastrais, fiscais, de contato e financeiros.

## Estrutura

| Campo | Tipo | Descrição |
|-------|------|-----------|
| CODIGO | VARCHAR(6) | **PK** - Código do cliente |
| NOME | VARCHAR(80) | Nome/Razão Social do cliente |
| FANTASIA | VARCHAR(80) | Nome fantasia |
| ENDERECO | VARCHAR(80) | Endereço |
| BAIRRO | VARCHAR(30) | Bairro |
| CIDADE | VARCHAR(40) | Cidade |
| UF | CHAR(2) | Estado (UF) |
| CEP | VARCHAR(10) | CEP |
| TELEFONE1 | VARCHAR(15) | Telefone principal |
| TELEFONE2 | VARCHAR(15) | Telefone secundário |
| CELULAR | VARCHAR(15) | Número de celular |
| CONTATO | VARCHAR(80) | Pessoa de contato |
| EMAIL | VARCHAR(80) | Endereço de e-mail |
| CPF | VARCHAR(14) | CPF (Pessoa Física) |
| CNPJ | VARCHAR(18) | CNPJ (Pessoa Jurídica) |
| RG | VARCHAR(20) | RG |
| DATA_CADASTRO | TIMESTAMP | Data de cadastro |
| CODREGIAO | VARCHAR(6) | **FK → [[C000005 - Regioes]]** |
| CODVENDEDOR | VARCHAR(6) | **FK → [[C000008 - Funcionarios]]** |
| CODCONVENIO | VARCHAR(6) | Código do convênio |
| SITUACAO | INTEGER | Situação (0=Ativo, 1=Inativo) |
| LIMITE_CREDITO | FLOAT | Limite de crédito |
| OBS | BLOB | Observações |
| CLASSIFICACAO | VARCHAR(10) | Classificação do cliente |
| INSCESTADUAL | VARCHAR(20) | Inscrição Estadual |
| INSCMUNICIPAL | VARCHAR(20) | Inscrição Municipal |
| DATANASCIMENTO | TIMESTAMP | Data de nascimento |
| PAI | VARCHAR(80) | Nome do pai |
| MAE | VARCHAR(80) | Nome da mãe |
| CONJUGE | VARCHAR(80) | Nome do cônjuge |
| RENDA | FLOAT | Renda mensal |
| PROFISSAO | VARCHAR(80) | Profissão |
| EMPRESA_TRABALHO | VARCHAR(80) | Empresa onde trabalha |
| ENDERECO_TRABALHO | VARCHAR(80) | Endereço do trabalho |
| TELEFONE_TRABALHO | VARCHAR(15) | Telefone do trabalho |
| Bairro_TRABALHO | VARCHAR(30) | Bairro do trabalho |
| CIDADE_TRABALHO | VARCHAR(40) | Cidade do trabalho |
| UF_TRABALHO | CHAR(2) | UF do trabalho |
| CEP_TRABALHO | VARCHAR(10) | CEP do trabalho |
| TEMPO_RESIDENCIA | VARCHAR(30) | Tempo de residência |
| SITUACAO_CADASTRAL | VARCHAR(30) | Situação cadastral |
| PISPASEP | VARCHAR(20) | PIS/PASEP |
| TELEFONE3 | VARCHAR(15) | Telefone adicional |
| USA_CHEQUE | INTEGER | Usa cheque (0/1) |
| USA_BOLETO | INTEGER | Usa boleto (0/1) |
| TIPO pessoa | VARCHAR(1) | Tipo (F=Física, J=Jurídica) |
| NUMERO | VARCHAR(10) | Número do endereço |
| COMPLEMENTO | VARCHAR(30) | Complemento do endereço |
| CODMUNICIPIO | VARCHAR(7) | Código IBGE do município |
| PAIS | VARCHAR(3) | Código do país |
| CODEMPRESA | INTEGER | Empresa (default 1) |
| CODLOJA | VARCHAR(6) | Loja |

## Relacionamentos

```
C000007.CODREGIAO    → C000005.CODIGO
C000007.CODVENDEDOR  → C000008.CODIGO
C000007.CODIGO       → C000049.CODCLIENTE  (financeiro)
C000007.CODIGO       → C000048.CODCLIENTE  (vendas)
```

## Consultas Comuns

### Listar clientes ativos
```sql
SELECT
  C.CODIGO,
  C.NOME,
  C.FANTASIA,
  C.CIDADE,
  C.UF,
  C.TELEFONE1,
  C.CELULAR,
  C.CPF,
  C.CNPJ
FROM C000007 C
WHERE C.SITUACAO = 0
ORDER BY C.NOME;
```

### Buscar cliente por CPF
```sql
SELECT * FROM C000007
WHERE CPF = '123.456.789-00';
```

### Buscar cliente por CNPJ
```sql
SELECT * FROM C000007
WHERE CNPJ = '12.345.678/0001-90';
```

### Buscar cliente por nome (parcial)
```sql
SELECT CODIGO, NOME, FANTASIA, CIDADE, UF
FROM C000007
WHERE UPPER(NOME) LIKE '%SILVA%'
ORDER BY NOME;
```

### Clientes por região com vendedor
```sql
SELECT
  C.CODIGO,
  C.NOME,
  C.CIDADE,
  C.UF,
  R.REGIAO,
  V.NOME AS VENDEDOR
FROM C000007 C
  LEFT JOIN C000005 R ON C.CODREGIAO = R.CODIGO
  LEFT JOIN C000008 V ON C.CODVENDEDOR = V.CODIGO
WHERE C.SITUACAO = 0
ORDER BY R.REGIAO, C.NOME;
```

### Clientes com saldo financeiro (título aberto)
```sql
SELECT
  C.CODIGO,
  C.NOME,
  C.CPF,
  C.CNPJ,
  SUM(F.VALOR) AS TOTAL_DEVIDO
FROM C000007 C
  INNER JOIN C000049 F ON C.CODIGO = F.CODCLIENTE
WHERE F.SITUACAO = 0
GROUP BY C.CODIGO, C.NOME, C.CPF, C.CNPJ
ORDER BY TOTAL_DEVIDO DESC;
```

### Clientes com limite de crédito
```sql
SELECT
  CODIGO,
  NOME,
  LIMITE_CREDITO,
  SITUACAO
FROM C000007
WHERE LIMITE_CREDITO > 0
  AND SITUACAO = 0
ORDER BY LIMITE_CREDITO DESC;
```

### Clientes inativos
```sql
SELECT CODIGO, NOME, CIDADE, UF
FROM C000007
WHERE SITUACAO = 1
ORDER BY NOME;
```
