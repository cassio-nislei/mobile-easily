# 📊 Easily ERP - Base de Dados Firebird

> **Servidor:** `xnet://C:\Easily_ERP\Server\BD\BASE.FDB`
> **Usuário:** `SYSDBA` | **Senha:** `masterkey`
> **Firebird:** 3.0 | **Dialeto:** SQL
> **Page Size:** 4096 | **Charset:** NONE

---

## 🗂️ Navegação por Módulo

### Cadastros Base
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000000]] | Sequenciador de Tabelas | [[C000000 - Sequenciador]] |
| [[C000001]] | Configurações do Sistema | [[C000001 - Config Sistema]] |
| [[C000003]] | Usuários do Sistema | [[C000003 - Usuarios]] |
| [[C000004]] | Empresas / Filiais | [[C000004 - Empresas]] |
| [[C000005]] | Regiões | [[C000005 - Regioes]] |
| [[C000006]] | Cidades | [[C000006 - Cidades]] |

### Pessoas
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000007]] | **Clientes** | [[C000007 - Clientes]] |
| [[C000008]] | **Funcionários** | [[C000008 - Funcionarios]] |
| [[C000009]] | **Fornecedores** | [[C000009 - Fornecedores]] |
| [[C000010]] | Transportadoras | [[C000010 - Transportadoras]] |
| [[C000019]] | Marcas / Fabricantes | [[C000019 - Marcas]] |

### Produtos & Estoque
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000025]] | **PRODUTOS** (principal) | [[C000025 - Produtos]] |
| [[C000100]] | **Estoque por Filial** | [[C000100 - Estoque]] |
| [[C000017]] | Grupos de Produtos | [[C000017 - Grupos]] |
| [[C000018]] | Subgrupos de Produtos | [[C000018 - Subgrupos]] |
| [[C000020]] | Numeração de Grade | [[C000020 - Grade Numeracao]] |
| [[C000021]] | Grade de Produtos | [[C000021 - Grade]] |
| [[C000022]] | Seriais de Produtos | [[C000022 - Seriais]] |
| [[C000026]] | Cálculo de Preço/Filial | [[C000026 - Calculo Preco]] |
| [[C000055]] | Códigos de Barras Extras | [[C000055 - Cod Barras]] |
| [[TABELA_PRECO]] | Tabela de Preços | [[TABELA_PRECO - Tabela Precos]] |

### Movimentação (Entradas/Saídas)
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000032]] | **Itens de Movimentação** | [[C000032 - Movimentacao Itens]] |
| [[C000030]] | CFOP | [[C000030 - CFOP]] |
| [[C000031]] | Notas de Entrada (Cabeçalho) | [[C000031 - Nota Entrada]] |
| [[C000036]] | Notas de Entrada (backup) | [[C000036 - Nota Entrada Backup]] |

### Compras
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000037]] | Pedidos de Compra (Cabeçalho) | [[C000037 - Pedido Compra]] |
| [[C000038]] | Itens de Pedido de Compra | [[C000038 - Item Pedido Compra]] |
| [[C000039]] | Itens Grade (Compra) | [[C000039 - Grade Compra]] |

### Vendas
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000048]] | **Vendas** (Cabeçalho) | [[C000048 - Vendas]] |
| [[C000049]] | **Contas a Receber** | [[C000049 - Contas Receber]] |
| [[C000050]] | Baixas Contas a Receber | [[C000050 - Baixa Receber]] |
| [[C000056]] | Orçamentos | [[C000056 - Orcamentos]] |
| [[C000057]] | Itens de Orçamento | [[C000057 - Item Orcamento]] |

### Notas Fiscais
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000061]] | **NF de Saída** (Cabeçalho) | [[C000061 - NF Saida]] |
| [[C000062]] | **Itens de NF de Saída** | [[C000062 - Item NF Saida]] |

### Financeiro
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000042]] | Movimentação Bancária | [[C000042 - Mov Bancaria]] |
| [[C000044]] | Caixa (Movimentação) | [[C000044 - Caixa]] |
| [[C000045]] | Operadores de Caixa | [[C000045 - Operador Caixa]] |
| [[C000046]] | **Contas a Pagar** | [[C000046 - Contas Pagar]] |
| [[C000046_1]] | Baixas Contas a Pagar | [[C000046_1 - Baixa Pagar]] |
| [[C000040]] | Cheques | [[C000040 - Cheques]] |
| [[C000041]] | Contas Correntes | [[C000041 - Contas Correntes]] |
| [[C000035]] | Plano de Contas | [[C000035 - Plano Contas]] |

### Serviços / OS
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000051]] | **Ordens de Serviço** | [[C000051 - OS]] |
| [[C000052]] | Setores | [[C000052 - Setores]] |
| [[C000053]] | Serviços da OS | [[C000053 - Servico OS]] |
| [[C000011]] | Serviços (Cadastro) | [[C000011 - Servicos]] |

### Fiscal / Tributário
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[C000023]] | Impostos por UF | [[C000023 - Impostos UF]] |
| [[CFOP]] | Natureza de Operação | [[CFOP - Natureza Operacao]] |
| [[NCM]] | NCM | [[NCM - NCM]] |
| [[CEST]] | CEST | [[CEST - CEST]] |
| [[TRIBUTACOES]] | Tributações | [[TRIBUTACOES - Tributacoes]] |

### Documentos Fiscais Eletrônicos
| Tabela | Descrição | Documento |
|--------|-----------|-----------|
| [[NFCE]] | NFCe | [[NFCE - NFCe]] |
| [[NFE_CCE]] | Cartas de Correção NFe | [[NFE_CCE - CCe]] |
| [[MDFE]] | MDF-e | [[MDFE - MDFe]] |
| [[EVENTOS_NFE]] | Eventos NFe | [[EVENTOS_NFE - Eventos NFe]] |

---

## 🔗 Mapa de Relacionamentos Principais

```
C000025 (Produtos)
  ├── C000017 (Grupo) ← CODGRUPO
  ├── C000018 (Subgrupo) ← CODSUBGRUPO
  ├── C000009 (Fornecedor) ← CODFORNECEDOR
  ├── C000019 (Marca) ← CODMARCA
  ├── C000100 (Estoque) ← CODPRODUTO
  ├── C000021 (Grade) ← CODPRODUTO
  ├── C000022 (Serial) ← CODPRODUTO
  └── C000026 (Preço/Filial) ← CODPRODUTO

C000048 (Vendas)
  ├── C000007 (Cliente) ← CODCLIENTE
  ├── C000008 (Vendedor) ← CODVENDEDOR
  ├── C000044 (Caixa) ← CODCAIXA
  └── C000049 (Receber) ← CODVENDA

C000061 (NF Saída)
  ├── C000062 (Itens NF) ← CODIGO
  ├── C000007 (Cliente) ← CODCLIENTE
  ├── C000010 (Transportadora) ← CODTRANSPORTADOR
  └── C000032 (Movimentação) ← CODNOTA

C000037 (Pedido Compra)
  ├── C000038 (Itens) ← CODNOTA
  └── C000009 (Fornecedor) ← CODFORNECEDOR

C000031 (Nota Entrada)
  ├── C000032 (Movimentação) ← CODNOTA
  └── C000009 (Fornecedor) ← CODFORNECEDOR
```

---

## 📝 Consultas de Referência Rápida

Ver [[Consultas Comuns]] para queries prontas de uso diário.

Ver [[Relatorios Padrao]] para relatórios que o sistema já gera.

---

## 🔧 Arquivos Delphi de Referência

| Arquivo | Módulo |
|---------|--------|
| `lista_produto2.pas` | Relatórios de produtos e estoque |
| `lista_venda2.pas` | Relatórios de vendas |
| `lista_notasaida.pas` | Relatórios de NF de saída |
| `lista_notasaida_c.pas` | Relatórios de NF de saída (complementar) |
| `lista_cliente2.pas` | Relatórios de clientes |
| `lista_fornecedor2.pas` | Relatórios de fornecedores |
| `lista_caixa2.pas` | Relatórios de caixa |
| `lista_receber2.pas` | Relatórios de contas a receber |
| `lista_pagar2.pas` | Relatórios de contas a pagar |
| `lista_notacompra.pas` | Relatórios de notas de compra |
| `lista_notaentrada.pas` | Relatórios de notas de entrada |
| `lista_pedido_compra.pas` | Relatórios de pedidos de compra |
| `lista_resumo_MOV.pas` | Resumo de movimentações |
| `lista_Contratos.pas` | Relatórios de contratos |
| `lista_ecf_reducao.pas` | Redução Z / ECF |
| `lista_entrada_sintegra.pas` | Sintegra entradas |
| `xloc_cliente.pas` | Localização de clientes |
| `xloc_produto.pas` | Localização de produtos |
