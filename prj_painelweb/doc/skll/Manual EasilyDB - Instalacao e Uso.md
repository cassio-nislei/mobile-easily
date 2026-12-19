# 📘 Manual EasilyDB - Instalação e Uso

> Guia completo para instalar e usar a skill **easilydb** no Claude Code para consultas ao banco de dados Firebird do Easily ERP.

---

## 📋 Índice

1. [Pré-requisitos](#pré-requisitos)
2. [Instalação da Skill](#instalação-da-skill)
3. [Primeira Conexão](#primeira-conexão)
4. [Como Usar](#como-usar)
5. [Exemplos Práticos](#exemplos-práticos)
6. [Operações CRUD](#operações-crud)
7. [Dicas e Truques](#dicas-e-truques)
8. [Solução de Problemas](#solução-de-problemas)

---

## Pré-requisitos

### Software Necessário

| Software | Versão | Onde Baixar |
|----------|--------|-------------|
| **Claude Code** | Latest | `npm install -g @anthropic-ai/claude-code` |
| **Firebird Client** | 3.0 | `C:\Program Files (x86)\Firebird\Firebird_3_0\fbclient.dll` |
| **Python** (opcional) | 3.8+ | `pip install firebirdsql` |

### Verificar Firebird Client

```bash
# Verificar se o fbclient.dll existe
dir "C:\Program Files (x86)\Firebird\Firebird_3_0\fbclient.dll"
```

Se não existir, instale o Firebird 3.0 Client Only:
- Download: https://firebirdsql.org/en/firebird-3-0/
- Escolha: **Firebird-3.0.x.x64.exe** ou **Firebird-3.0.x.x86.exe**

---

## Instalação da Skill

### Método 1: Diretórios do Claude Code (Recomendado)

A skill já está instalada em:
```
C:\Users\nislei\.claude\skills\easilydb\SKILL.md
```

### Método 2: Verificar se está funcionando

```bash
# Abrir Claude Code e digitar:
/easilydb
```

Se a skill estiver instalada corretamente, o Claude Code mostrará:
```
Skill "easilydb" loaded: Especialista em banco de dados Firebird 3.0 do Easily ERP...
```

### Estrutura da Skill

```
C:\Users\nislei\.claude\skills\easilydb\
└── SKILL.md                    # Skill principal
```

### Estrutura da Documentação

```
C:\Users\nislei\Documents\base\doc\
├── 00 - Index.md              # Navegação principal
├── Consultas Comuns.md        # Queries prontas
├── Conexao e Configuracao.md  # Configurações
├── Relatorios Padrao.md       # Relatórios do ERP
├── C000025 - Produtos.md      # Tabela produtos
├── C000000 - Sequenciador.md  # Gerador de IDs
├── C000007 - Clientes.md      # Tabela clientes
├── C000008 - Funcionarios.md  # Funcionários/vendedores
├── C000009 - Fornecedores.md  # Fornecedores
├── C000048 - Vendas.md        # Vendas
├── C000049 - Contas Receber.md # Contas a receber
├── C000046 - Contas Pagar.md  # Contas a pagar
├── C000044 - Caixa.md         # Caixa
├── C000100 - Estoque.md       # Estoque
├── C000061 - NF Saida.md      # Notas fiscais
└── Modulo Abate e Embarque.md # Indústria de carnes
```

---

## Primeira Conexão

### Testar Conexão com Python

```python
# Salvar como testar_conexao.py
import firebirdsql

try:
    conn = firebirdsql.connect(
        host='localhost',
        database=r'C:\Easily_ERP\Server\BD\BASE.FDB',
        port=3050,
        user='SYSDBA',
        password='masterkey',
        charset='NONE'
    )
    cursor = conn.cursor()
    cursor.execute("SELECT CODIGO, PRODUTO FROM C000025 WHERE ATIVA = '1' ORDER BY PRODUTO")
    rows = cursor.fetchall()
    print(f"✅ Conexão OK! {len(rows)} produtos encontrados.")
    for row in rows[:5]:
        print(f"  {row[0]} - {row[1]}")
    conn.close()
except Exception as e:
    print(f"❌ Erro: {e}")
```

### Testar Conexão com Node.js

```javascript
// Salvar como testar_conexao.js
const firebird = require('node-firebird');

const options = {
    host: 'localhost',
    port: 3050,
    database: 'C:\\Easily_ERP\\Server\\BD\\BASE.FDB',
    user: 'SYSDBA',
    password: 'masterkey'
};

firebird.attach(options, function(err, db) {
    if (err) {
        console.error('❌ Erro:', err);
        return;
    }
    console.log('✅ Conexão OK!');
    db.query('SELECT CODIGO, PRODUTO FROM C000025 WHERE ATIVA = ? ORDER BY PRODUTO', ['1'],
        function(err, result) {
            console.log(`${result.length} produtos encontrados.`);
            result.slice(0, 5).forEach(row => {
                console.log(`  ${row.CODIGO} - ${row.PRODUTO}`);
            });
            db.detach();
        }
    );
});
```

---

## Como Usar

### Ativar a Skill

```
/easilydb
```

Ou simplesmente comece sua pergunta e o Claude Code usará automaticamente se detectar que é sobre o banco Easily.

### Comandos Básicos

#### 1. Listar Produtos
```
/easilydb
Lista todos os produtos ativos com estoque
```

#### 2. Buscar Cliente
```
/easilydb
Busca o cliente com CPF 123.456.789-00
```

#### 3. Relatório de Vendas
```
/easilydb
Gera um relatório de vendas do dia 01/07/2026 a 31/07/2026
```

#### 4. Consulta de Estoque
```
/easilydb
Quais produtos estão com estoque abaixo do mínimo?
```

---

## Exemplos Práticos

### Exemplo 1: Relatório de Estoque Completo

**Pergunta:**
```
/easilydb
Monta um relatório de estoque completo com código, nome, unidade, preço de custo, 
preço de venda, estoque atual, grupo e fornecedor. Apenas produtos ativos.
```

**SQL Gerado:**
```sql
SELECT
  P.CODIGO, P.PRODUTO, P.UNIDADE,
  P.PRECOCUSTO, P.PRECOVENDA,
  E.ESTOQUE_ATUAL, G.GRUPO, F.NOME AS FORNECEDOR
FROM C000025 P
  LEFT JOIN C000100 E ON P.CODIGO = E.CODPRODUTO
  LEFT JOIN C000017 G ON P.CODGRUPO = G.CODIGO
  LEFT JOIN C000009 F ON P.CODFORNECEDOR = F.CODIGO
WHERE P.ATIVA = '1'
ORDER BY P.PRODUTO;
```

---

### Exemplo 2: Vendas por Vendedor

**Pergunta:**
```
/easilydb
Gera um resumo de vendas por vendedor no mês de julho de 2026, 
mostrando quantidade de vendas, total e ticket médio.
```

**SQL Gerado:**
```sql
SELECT
  F.CODIGO, F.NOME,
  COUNT(V.CODIGO) AS QTD_VENDAS,
  SUM(V.TOTAL) AS TOTAL_VENDAS,
  AVG(V.TOTAL) AS TICKET_MEDIO
FROM C000048 V
  INNER JOIN C000008 F ON V.CODVENDEDOR = F.CODIGO
WHERE V.DATA >= '01.07.2026' AND V.DATA <= '31.07.2026'
  AND V.SITUACAO = 1
GROUP BY F.CODIGO, F.NOME
ORDER BY TOTAL_VENDAS DESC;
```

---

### Exemplo 3: Contas a Receber Vencidas

**Pergunta:**
```
/easilydb
Lista todas as contas a receber vencidas com nome do cliente, 
valor, data de vencimento e dias de atraso.
```

**SQL Gerado:**
```sql
SELECT
  R.CODIGO, R.DOCUMENTO,
  R.DATA_VENCIMENTO, R.VALOR_ATUAL,
  C.NOME AS CLIENTE,
  CAST(CURRENT_TIMESTAMP AS DATE) - CAST(R.DATA_VENCIMENTO AS DATE) AS DIAS_ATRASO
FROM C000049 R
  LEFT JOIN C000007 C ON R.CODCLIENTE = C.CODIGO
WHERE R.SITUACAO = 1
  AND R.DATA_VENCIMENTO < CURRENT_TIMESTAMP
ORDER BY R.DATA_VENCIMENTO;
```

---

### Exemplo 4: Notas Fiscais de Saída

**Pergunta:**
```
/easilydb
Monta um relatório de NF de saída de julho/2026 com número, data, 
cliente, valor total, transportadora e vendedor.
```

**SQL Gerado:**
```sql
SELECT
  N.NUMERO, N.DATA, N.TOTAL_NOTA,
  C.NOME AS CLIENTE, C.CNPJ,
  T.NOME AS TRANSPORTADORA,
  V.NOME AS VENDEDOR
FROM C000061 N
  LEFT JOIN C000007 C ON N.CODCLIENTE = C.CODIGO
  LEFT JOIN C000010 T ON N.CODTRANSPORTADOR = T.CODIGO
  LEFT JOIN C000008 V ON N.CODVENDEDOR = V.CODIGO
WHERE N.DATA >= '01.07.2026' AND N.DATA <= '31.07.2026'
ORDER BY N.NUMERO;
```

---

### Exemplo 5: Consulta de Abate (Indústria de Carnes)

**Pergunta:**
```
/easilydb
Gera um relatório de abate por animal no período de 01/07/2026 a 31/07/2026,
mostrando data, lote, nome do pecuarista, quantidade de animais, kilos e média.
```

**SQL Gerado:**
```sql
SELECT
  vw_abates.DATA, vw_abates.LOTE, vw_abates.NOME,
  vw_abates.ANIMAIS, vw_abates.KILOS, vw_abates.MEDIA,
  CADANIMAL.DESCRICAO
FROM vw_abates
  INNER JOIN CADANIMAL ON (CADANIMAL.CODIGO = vw_abates.CODPRODUTO)
WHERE vw_abates.DATA >= :data1 AND vw_abates.DATA <= :data2
ORDER BY CADANIMAL.DESCRICAO;
```

---

### Exemplo 6: Resumo de Entradas e Saídas (Embarque/Desossa)

**Pergunta:**
```
/easilydb
Monta um resumo de movimentação com produção (desossa), vendas (embarque) 
e pagamentos de abate no período de 01/07/2026 a 31/07/2026.
```

**SQL Gerado (3 queries):**
```sql
-- 1. Produção (Desossa)
SELECT
  D.CODIGOPRODUTO, P.PRODUTO,
  SUM(D.QTDEKG) AS PRODUZIDO,
  COALESCE(SUM(P.PRECOCUSTO * D.QTDEKG), 0) AS CUSTO
FROM C000025 P
  INNER JOIN DESOSSA D ON (D.CODIGOPRODUTO = P.CODIGO)
WHERE D.DATAEMISSAO BETWEEN '01.07.2026' AND '31.07.2026'
GROUP BY D.CODIGOPRODUTO, P.PRODUTO;

-- 2. Vendas (Embarque)
SELECT
  E.CODIGOPRODUTO, P.PRODUTO, G.GRUPO,
  SUM(E.QTDEKG) AS VENDIDO,
  SUM(E.VALOR * E.QTDEKG) AS VALOR
FROM C000025 P
  INNER JOIN EMBARQUE E ON (E.CODIGOPRODUTO = P.CODIGO)
  INNER JOIN C000017 G ON (G.CODIGO = P.CODGRUPO)
WHERE E.DATAEMISSAO BETWEEN '01.07.2026' AND '31.07.2026'
GROUP BY E.CODIGOPRODUTO, P.PRODUTO, G.GRUPO;

-- 3. Pagamento de Abate
SELECT
  PAG.DESCRICAO,
  SUM(PAG.QTDE) AS QTDE,
  SUM(PAG.PESO) AS PESO,
  SUM(PAG.TOTAL) AS TOTAL
FROM PAGAMENTO PAG
WHERE PAG.DATAABATE BETWEEN '01.07.2026' AND '31.07.2026'
GROUP BY PAG.DESCRICAO;
```

---

## Operações CRUD

### ⚠️ IMPORTANTE
Operações de escrita (INSERT, UPDATE, DELETE) **SEMPRE** pedem confirmação antes de executar.

### INSERT - Inserir Cliente

**Pergunta:**
```
/easilydb
Insere um novo cliente: código 000999, nome "João da Silva", 
endereco "Rua A, 123", cidade "São Paulo", UF "SP"
```

**SQL Gerado:**
```sql
INSERT INTO C000007 (
  CODIGO, NOME, ENDERECO, CIDADE, UF, DATA_CADASTRO, SITUACAO
) VALUES (
  '000999', 'João da Silva', 'Rua A, 123', 'São Paulo', 'SP',
  CURRENT_TIMESTAMP, 0
);
```

---

### UPDATE - Atualizar Preço

**Pergunta:**
```
/easilydb
Atualiza o preço de venda do produto 000001 para R$ 25,90
```

**SQL Gerado:**
```sql
UPDATE C000025
SET PRECOVENDA = 25.90,
    DATA_REMARCACAO_VENDA = CURRENT_TIMESTAMP
WHERE CODIGO = '000001';
```

---

### UPDATE - Baixar Conta a Receber

**Pergunta:**
```
/easilydb
Baixa a conta a receber código 000001 com valor pago R$ 150,00
```

**SQL Gerado:**
```sql
UPDATE C000049
SET SITUACAO = 2,
    DATA_PAGAMENTO = CURRENT_TIMESTAMP,
    VALOR_PAGO = 150.00
WHERE CODIGO = '000001';
```

---

### DELETE - ⚠️ Cuidado

**Pergunta:**
```
/easilydb
Remove o orçamento código 000999
```

**SQL Gerado (com aviso):**
```sql
-- ⚠️ ATENÇÃO: Esta operação irá REMOVER permanentemente o registro!
DELETE FROM C000057 WHERE CODIGO = '000999';
```

---

## Dicas e Truques

### 1. Usar Parâmetros de Data

```
/easilydb
Gera um relatório de vendas do mês passado
```

O Claude Code calculará automaticamente as datas:
```sql
WHERE DATA >= '01.06.2026' AND DATA <= '30.06.2026'
```

---

### 2. Paginação de Resultados

Se a consulta retornar muitos resultados:

```
/easilydb
Lista os 50 primeiros produtos mais vendidos
```

```sql
SELECT FIRST 50
  P.CODIGO, P.PRODUTO, SUM(M.QTDE) AS TOTAL_VENDIDO
FROM C000032 M
  INNER JOIN C000025 P ON M.CODPRODUTO = P.CODIGO
WHERE M.MOVIMENTO = 2
GROUP BY P.CODIGO, P.PRODUTO
ORDER BY TOTAL_VENDIDO DESC;
```

---

### 3. Busca por Texto

```
/easilydb
Busca todos os produtos que contêm "ARROZ" no nome
```

```sql
SELECT CODIGO, PRODUTO, PRECOVENDA
FROM C000025
WHERE UPPER(PRODUTO) LIKE '%ARROZ%'
  AND ATIVA = '1';
```

---

### 4. Consultas com Múltiplos Filtros

```
/easilydb
Lista contas a pagar do fornecedor "Distribuidora XYZ" 
com vencimento em julho/2026 e valor acima de R$ 1.000
```

```sql
SELECT
  P.CODIGO, P.DOCUMENTO, P.DATA_VENCIMENTO, P.VALOR,
  F.NOME AS FORNECEDOR
FROM C000046 P
  LEFT JOIN C000009 F ON P.CODFORNECEDOR = F.CODIGO
WHERE UPPER(F.NOME) LIKE '%DISTRIBUIDORA XYZ%'
  AND P.DATA_VENCIMENTO >= '01.07.2026'
  AND P.DATA_VENCIMENTO <= '31.07.2026'
  AND P.VALOR > 1000
  AND P.SITUACAO = 1;
```

---

### 5. Stored Procedures

```
/easilydb
Executa a posição de estoque via stored procedure
```

```sql
SELECT * FROM PRC_POSICAO_ESTOQUE
WHERE CODIGO <> '000000'
ORDER BY PRODUTO;
```

---

### 6. Exportar para Excel

```
/easilydb
Gera um relatório de vendas por cliente em formato que posso copiar para o Excel
```

O Claude Code formatará os dados como CSV ou TSV para fácil cópia.

---

## Solução de Problemas

### Problema 1: "fbclient.dll not found"

**Solução:**
```
1. Verificar se o Firebird está instalado:
   dir "C:\Program Files (x86)\Firebird\Firebird_3_0\fbclient.dll"

2. Se não estiver, baixar o Firebird Client:
   https://firebirdsql.org/en/firebird-3-0/

3. Adicionar ao PATH do sistema:
   set PATH=%PATH%;C:\Program Files (x86)\Firebird\Firebird_3_0
```

---

### Problema 2: "Cannot connect to database"

**Solução:**
```
1. Verificar se o Easily ERP está fechado (lock do banco)

2. Verificar se o caminho está correto:
   dir "C:\Easily_ERP\Server\BD\BASE.FDB"

3. Testar conexão com isql ou IBExpert:
   isql -user SYSDBA -password masterkey
   > connect "C:\Easily_ERP\Server\BD\BASE.FDB";
```

---

### Problema 3: "Permission denied"

**Solução:**
```
1. Verificar permissões de leitura na pasta:
   icacls "C:\Easily_ERP\Server\BD"

2. Rodar como administrador se necessário
```

---

### Problema 4: Skill não aparece

**Solução:**
```
1. Verificar se o arquivo existe:
   dir "C:\Users\nislei\.claude\skills\easilydb\SKILL.md"

2. Reiniciar o Claude Code

3. Digitar /easilydb para forçar o carregamento
```

---

## 📚 Referência Rápida

### Tabelas Mais Usadas

| Tabela | Descrição | Uso Comum |
|--------|-----------|-----------|
| C000025 | Produtos | Estoque, preços |
| C000100 | Estoque por filial | Saldos |
| C000007 | Clientes | Cadastro |
| C000008 | Funcionários | Vendedores |
| C000009 | Fornecedores | Compras |
| C000048 | Vendas | Faturamento |
| C000049 | Contas a receber | Financeiro |
| C000046 | Contas a pagar | Financeiro |
| C000044 | Caixa | Movimentação |
| C000061 | NF Saída | Fiscal |
| C000032 | Itens movimentação | Estoque |

### Valores de Referência

| Campo | Valores |
|-------|---------|
| MOVIMENTO | 1=Entrada, 2=Saída, 3=Devol.Ent, 4=Devol.Sai, 5=Transfer |
| SITUACAO (Vendas) | 1=Ativa, 2=Cancelada |
| SITUACAO (Financeiro) | 1=Pendente, 2=Baixada, 3=Cancelada |
| ATIVA | '1'=Ativo, '0'=Inativo |

### Conexão

```
Servidor:  C:\Easily_ERP\Server\BD\BASE.FDB
Usuário:   SYSDBA
Senha:     masterkey
Firebird:  3.0
Dialect:   3
```

---

> **Versão:** 1.0  
> **Autor:** Claude Code - EasilyDB Skill  
> **Data:** Julho/2026
