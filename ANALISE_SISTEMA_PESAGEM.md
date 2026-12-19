# Análise Completa - Sistema de Pesagem de Expedição (Frigorífico)

## 🎯 Visão Geral da Arquitetura

```
┌─────────────────────────────────────────────────────────────────────┐
│                    ARQUITETURA DO SISTEMA                           │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────┐       ┌─────────────────┐       ┌────────────┐  │
│  │  React Native │◄─────►│  Node.js Backend │◄─────►│  Firebird  │  │
│  │     App       │       │   (API/Sync)     │       │  (Server)  │  │
│  │  (SQLite)     │       │                  │       │            │  │
│  └──────────────┘       └─────────────────┘       └────────────┘  │
│        │                        │                        │         │
│        ▼                        ▼                        ▼         │
│  c000056, c000057          Sync Logic              c000056,       │
│  c000007, c000025          Controllers              c000057,       │
│  embarque,                 & Services               c000007,       │
│  embarquecx                                         c000025        │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

---

## 📊 Modelagem de Dados - Tabelas Envolvidas

| Tabela | Descrição | Chave Primária | Campos de Sincronismo |
|--------|-----------|----------------|----------------------|
| **c000056** | Pedidos/Cabeçalho | `numpedido` | `DT_SINC_REC` (local), `DT_SINC_ENV` (server) |
| **c000057** | Itens do Pedido | `numpedido` + `item` | Herda sincronismo do c000056 |
| **c000007** | Clientes | `codcliente` | - |
| **c000025** | Produtos | `codproduto` | - |
| **embarque** | Embarques | `numembarque` | `DT_SINC_REC` (server), `status` (local: 'N'/'S') |
| **embarquecx** | Caixas do Embarque | `numembarque` + `item` | `DT_SINC_REC` (server), `status` (local: 'N'/'S') |

---

## 🔄 WORKFLOW - PASSO A PASSO PARA IMPLEMENTAÇÃO

---

## 📥 FLUXO 1: "BAIXAR DADOS" (Download - Server → Local)

### Passo 1: Preparação e Validação
```
1.1 Verificar conectividade com Firebird (server)
1.2 Abrir transação no SQLite local (BEGIN TRANSACTION)
1.3 Obter último DT_SINC_REC local da c000056 (para delta sync)
1.4 Obter lista de codcliente permitidos (baixa todos que não tem na local)
```

### Passo 2: Download da Tabela c000056 (Pedidos)
```
2.1 Query no Firebird:
    SELECT * FROM c000056 
    WHERE codcliente NOT IN (SELECT codcliente FROM c000056_local)
      AND DT_SINC_ENV IS NOT NULL
      AND (DT_SINC_REC IS NULL OR DT_SINC_REC < DT_SINC_ENV)
    ORDER BY DT_SINC_ENV

2.2 Para cada pedido baixado:
    - INSERT OR REPLACE no SQLite local c000056
    - Preencher DT_SINC_REC = datetime('now') no registro local
    - Coletar numpedido para buscar itens

2.3 Se NENHUM pedido baixado → COMMIT e retornar sucesso (sem itens para baixar)
```

### Passo 3: Download da Tabela c000057 (Itens) - **REGRA CRÍTICA**
```
3.1 SÓ EXECUTAR se Passo 2 baixou pelo menos 1 pedido
3.2 Query no Firebird:
    SELECT * FROM c000057 
    WHERE numpedido IN (lista_numpedidos_baixados_no_passo_2)

3.3 Para cada item:
    - INSERT OR REPLACE no SQLite local c000057
    - (Opcional) Preencher DT_SINC_REC local se houver campo

3.4 REGRA: Itens ÓRFÃOS (pedido não veio no passo 2) NÃO SÃO BAIXADOS
```

### Passo 4: Download de Tabelas Auxiliares (Clientes e Produtos)
```
4.1 Clientes (c000007):
    SELECT * FROM c000007 
    WHERE codcliente IN (SELECT DISTINCT codcliente FROM c000056_local_recém_baixados)
    
    INSERT OR REPLACE no SQLite local

4.2 Produtos (c000025):
    SELECT * FROM c000025 
    WHERE codproduto IN (SELECT DISTINCT codproduto FROM c000057_local_recém_baixados)
    
    INSERT OR REPLACE no SQLite local
```

### Passo 5: Finalização
```
5.1 COMMIT transação SQLite
5.2 Retornar resumo: { pedidos_baixados, itens_baixados, clientes_atualizados, produtos_atualizados }
5.3 Log de auditoria (timestamp, usuário, qtd registros)
```

---

## 📤 FLUXO 2: "INICIAR ENVIO" (Upload - Local → Server)

### Passo 1: Validação Pré-envio
```
1.1 Verificar conectividade com Firebird
1.2 No SQLite local, buscar embarques pendentes:
    SELECT * FROM embarque WHERE status = 'N' 
    AND (EXISTS SELECT 1 FROM embarquecx WHERE numembarque = embarque.numembarque AND status = 'N')
    
    REGRA: Só envia se embarque OU embarquecx não estiverem vazios
```

### Passo 2: Envio da Tabela embarque (Cabeçalho)
```
2.1 Iniciar transação no Firebird (server)
2.2 Para cada embarque com status='N':
    - INSERT no Firebird embarque
    - Preencher DT_SINC_REC = CURRENT_TIMESTAMP no Firebird
    - Obter numembarque gerado (se auto-incremento)

2.3 Se FALHA → ROLLBACK Firebird, retornar erro, NÃO alterar SQLite local
```

### Passo 3: Envio da Tabela embarquecx (Itens/Caixas)
```
3.1 SÓ EXECUTAR se Passo 2 SUCESSO
3.2 Para cada caixa do embarque recém-enviado (status='N'):
    - INSERT no Firebird embarquecx
    - Preencher DT_SINC_REC = CURRENT_TIMESTAMP no Firebird
    - Vincular ao numembarque do passo 2

3.3 Se FALHA → ROLLBACK Firebird (inclui passo 2), retornar erro
```

### Passo 4: Confirmação e Atualização Local (SQLite)
```
4.1 SOMENTE se Passo 2 E 3 SUCESSO (COMMIT no Firebird):
    UPDATE embarque SET status = 'S' WHERE numembarque IN (enviados_com_sucesso)
    UPDATE embarquecx SET status = 'S' WHERE numembarque IN (enviados_com_sucesso)

4.2 COMMIT transação SQLite local
```

### Passo 5: Finalização
```
5.1 Retornar resumo: { embarques_enviados, caixas_enviadas, erros_se_houver }
5.2 Log de auditoria
```

---

## 🛡️ REGRAS DE NÃO DUPLICIDADE - IMPLEMENTAÇÃO CRÍTICA

### Para DOWNLOAD (c000056/c000057):
```sql
-- No Firebird: controle via DT_SINC_ENV
-- Server preenche DT_SINC_ENV ao enviar, mobile preenche DT_SINC_REC ao receber

-- Query segura para download:
SELECT * FROM c000056 
WHERE codcliente NOT IN (SELECT codcliente FROM c000056_local)
  AND DT_SINC_ENV IS NOT NULL           -- Server já preparou para envio
  AND (DT_SINC_REC IS NULL              -- Mobile ainda não recebeu
       OR DT_SINC_REC < DT_SINC_ENV)     -- Ou server reenviou (atualização)
```

### Para UPLOAD (embarque/embarquecx):
```sql
-- No SQLite local: controle via status 'N'/'S'
-- 'N' = Novo/Pendente envio
-- 'S' = Enviado com sucesso (confirmado)

-- Query para envio:
SELECT * FROM embarque WHERE status = 'N'
SELECT * FROM embarquecx WHERE status = 'N' AND numembarque IN (...)
```

---

## 🏗️ ESTRUTURA DO BACKEND NODE.JS PROPOSTA

```
backend/
├── package.json
├── .env.example
├── .env
├── src/
│   ├── config/
│   │   ├── database.js          # Config Firebird + SQLite
│   │   ├── syncConfig.js        # Configurações de sincronismo
│   │   └── env.js               # Validação de variáveis de ambiente
│   ├── database/
│   │   ├── firebird.js          # Pool/conexão Firebird
│   │   ├── sqlite.js            # Conexão SQLite (better-sqlite3)
│   │   └── migrations/
│   │       └── 001_initial_schema.sql
│   ├── services/
│   │   ├── downloadService.js   # Lógica "Baixar Dados"
│   │   ├── uploadService.js     # Lógica "Iniciar Envio"
│   │   ├── syncController.js    # Orquestrador principal
│   │   ├── autoSyncService.js   # Sync automático (background)
│   │   └── auditService.js      # Logs de auditoria
│   ├── repositories/
│   │   ├── pedidoRepository.js  # c000056/c000057
│   │   ├── clienteRepository.js # c000007
│   │   ├── produtoRepository.js # c000025
│   │   ├── embarqueRepository.js
│   │   └── embarqueCxRepository.js
│   ├── routes/
│   │   ├── syncRoutes.js        # Endpoints: /sync/download, /sync/upload
│   │   └── healthRoutes.js      # Health check
│   ├── middleware/
│   │   ├── validation.js
│   │   ├── errorHandler.js
│   │   └── syncLock.js          # Mutex para sync concorrente
│   ├── utils/
│   │   ├── dateUtils.js
│   │   ├── transaction.js       # Helpers transação distribuída
│   │   └── logger.js
│   ├── app.js                   # Fastify setup
│   └── server.js                # Entry point
├── tests/
│   ├── unit/
│   └── integration/
└── README.md
```

---

## 🔧 TECNOLOGIAS RECOMENDADAS

| Camada | Tecnologia | Justificativa |
|--------|------------|---------------|
| **Runtime** | Node.js 20+ LTS | Suporte longo, performance |
| **Framework** | Fastify | Mais rápido que Express, validação nativa |
| **Firebird** | node-firebird | Driver nativo, suporte a promises |
| **SQLite** | better-sqlite3 | Síncrono, rápido, sem dependências nativas complexas |
| **Validação** | Zod | Type-safe, integração Fastify |
| **Logs** | Pino | JSON logs, performance |
| **Agendamento** | node-cron | Sync automático background |
| **Variáveis Ambiente** | dotenv | Configuração segura |

---

## ⚠️ PONTOS DE ATENÇÃO CRÍTICOS

### 1. **Transação Distribuída (Two-Phase Commit Simulado)**
- Firebird e SQLite são bancos diferentes → não há transação ACID nativa entre eles
- **Solução**: Pattern "Saga" com compensação:
  - Fase 1: Grava no Firebird (prepara)
  - Fase 2: Se sucesso, atualiza SQLite (confirma)
  - Se falha em qualquer fase → Rollback Firebird + NÃO altera SQLite

### 2. **Concorrência e Locks**
```javascript
// Usar mutex/lock por operação de sync
const syncLock = new AsyncLock();
// await syncLock.acquire('download', async () => { ... })
```

### 3. **Campos de Data/Hora - Timezone**
- **Firebird**: `TIMESTAMP` (sem timezone) → assumir UTC ou timezone do servidor
- **SQLite**: `datetime('now')` → UTC por padrão
- **Padronização**: Sempre converter para UTC ISO 8601 (`YYYY-MM-DDTHH:mm:ss.sssZ`)

### 4. **Tratamento de Conflitos**
- **Download**: Server wins (dados mestres vêm do ERP)
- **Upload**: Mobile wins (embarque é gerado no mobile)

### 5. **Performance - Batch Operations**
```javascript
// Use transações em lote (batch)
sqlite.exec('BEGIN TRANSACTION');
pedidos.forEach(p => stmtInsert.run(p));
sqlite.exec('COMMIT');
```

---

## 📝 EXEMPLO DE IMPLEMENTAÇÃO - SERVIÇO DE DOWNLOAD

```javascript
// services/downloadService.js
class DownloadService {
  constructor(firebird, sqlite, audit) {
    this.fb = firebird;
    this.sqlite = sqlite;
    this.audit = audit;
  }

  async downloadData() {
    const syncId = crypto.randomUUID();
    const inicio = new Date();
    
    try {
      // 1. Último sync local
      const ultimoSync = this.sqlite.prepare(`
        SELECT MAX(DT_SINC_REC) as ultima FROM c000056
      `).get();
      
      // 2. Baixar pedidos (c000056) - clientes que não existem local
      const pedidos = await this.fb.query(`
        SELECT * FROM c000056
        WHERE codcliente NOT IN (SELECT DISTINCT codcliente FROM c000056)
          AND DT_SINC_ENV IS NOT NULL
          AND (DT_SINC_REC IS NULL OR DT_SINC_REC < DT_SINC_ENV)
        ORDER BY DT_SINC_ENV
      `);

      if (pedidos.length === 0) {
        return { success: true, pedidos: 0, itens: 0, clientes: 0, produtos: 0 };
      }

      const numPedidos = pedidos.map(p => p.numpedido);
      const placeholders = numPedidos.map(() => '?').join(',');

      // 3. Transação SQLite
      this.sqlite.exec('BEGIN TRANSACTION');
      
      try {
        // 3.1 Inserir pedidos + setar DT_SINC_REC local
        const stmtPedido = this.sqlite.prepare(`
          INSERT OR REPLACE INTO c000056 (..., DT_SINC_REC) 
          VALUES (..., datetime('now'))
        `);
        for (const p of pedidos) stmtPedido.run(...Object.values(p));

        // 3.2 Baixar itens (c000057) - SÓ se veio pedidos
        const itens = await this.fb.query(`
          SELECT * FROM c000057 WHERE numpedido IN (${placeholders})
        `, numPedidos);
        
        const stmtItem = this.sqlite.prepare(`
          INSERT OR REPLACE INTO c000057 (...) VALUES (...)
        `);
        for (const i of itens) stmtItem.run(...Object.values(i));

        // 3.3 Clientes (c000007)
        const codClientes = [...new Set(pedidos.map(p => p.codcliente))];
        const cliPlaceholders = codClientes.map(() => '?').join(',');
        const clientes = await this.fb.query(`
          SELECT * FROM c000007 WHERE codcliente IN (${cliPlaceholders})
        `, codClientes);
        
        const stmtCli = this.sqlite.prepare(`INSERT OR REPLACE INTO c000007 ...`);
        for (const c of clientes) stmtCli.run(...Object.values(c));

        // 3.4 Produtos (c000025)
        const codProdutos = [...new Set(itens.map(i => i.codproduto))];
        const prodPlaceholders = codProdutos.map(() => '?').join(',');
        const produtos = await this.fb.query(`
          SELECT * FROM c000025 WHERE codproduto IN (${prodPlaceholders})
        `, codProdutos);
        
        const stmtProd = this.sqlite.prepare(`INSERT OR REPLACE INTO c000025 ...`);
        for (const p of produtos) stmtProd.run(...Object.values(p));

        this.sqlite.exec('COMMIT');

        // 4. Auditoria
        await this.audit.log({
          syncId, tipo: 'DOWNLOAD', inicio, fim: new Date(),
          qtdPedidos: pedidos.length, qtdItens: itens.length,
          qtdClientes: clientes.length, qtdProdutos: produtos.length
        });

        return { 
          success: true, 
          pedidos: pedidos.length, 
          itens: itens.length,
          clientes: clientes.length,
          produtos: produtos.length
        };
        
      } catch (err) {
        this.sqlite.exec('ROLLBACK');
        throw err;
      }
      
    } catch (error) {
      await this.audit.log({ syncId, tipo: 'DOWNLOAD', erro: error.message, inicio, fim: new Date() });
      throw error;
    }
  }
}
```

---

## 📝 EXEMPLO - SERVIÇO DE UPLOAD

```javascript
// services/uploadService.js
class UploadService {
  constructor(firebird, sqlite, audit) {
    this.fb = firebird;
    this.sqlite = sqlite;
    this.audit = audit;
  }

  async uploadData() {
    const syncId = crypto.randomUUID();
    const inicio = new Date();
    
    // 1. Buscar embarques pendentes (status = 'N')
    const embarques = this.sqlite.prepare(`
      SELECT * FROM embarque WHERE status = 'N'
    `).all();

    if (embarques.length === 0) {
      return { success: true, embarques: 0, caixas: 0 };
    }

    const numEmbarques = embarques.map(e => e.numembarque);
    const placeholders = numEmbarques.map(() => '?').join(',');

    // 2. Buscar caixas pendentes
    const caixas = this.sqlite.prepare(`
      SELECT * FROM embarquecx 
      WHERE status = 'N' AND numembarque IN (${placeholders})
    `).all(numEmbarques);

    // Verificar se há algo para enviar
    if (embarques.length === 0 && caixas.length === 0) {
      return { success: true, embarques: 0, caixas: 0 };
    }

    // 3. Transação Firebird (SERVER)
    const fbConn = await this.fb.getConnection();
    await fbConn.beginTransaction();
    
    try {
      // 3.1 Inserir embarques no Firebird
      for (const emb of embarques) {
        await fbConn.query(`
          INSERT INTO embarque (..., DT_SINC_REC) 
          VALUES (..., CURRENT_TIMESTAMP)
        `, [...Object.values(emb).filter((_, i) => i !== 0)]);
      }

      // 3.2 Inserir caixas no Firebird
      for (const cx of caixas) {
        await fbConn.query(`
          INSERT INTO embarquecx (..., DT_SINC_REC) 
          VALUES (..., CURRENT_TIMESTAMP)
        `, [...Object.values(cx).filter((_, i) => i !== 0)]);
      }

      await fbConn.commit();

      // 4. SUCESSO: Atualizar status local para 'S'
      this.sqlite.exec('BEGIN TRANSACTION');
      try {
        const stmtEmb = this.sqlite.prepare(`UPDATE embarque SET status = 'S' WHERE numembarque = ?`);
        const stmtCx = this.sqlite.prepare(`UPDATE embarquecx SET status = 'S' WHERE numembarque = ? AND item = ?`);
        
        for (const emb of embarques) stmtEmb.run(emb.numembarque);
        for (const cx of caixas) stmtCx.run(cx.numembarque, cx.item);
        
        this.sqlite.exec('COMMIT');
      } catch (err) {
        this.sqlite.exec('ROLLBACK');
        throw err;
      }

      await this.audit.log({ syncId, tipo: 'UPLOAD', inicio, fim: new Date(), 
        qtdEmbarques: embarques.length, qtdCaixas: caixas.length });

      return { success: true, embarques: embarques.length, caixas: caixas.length };

    } catch (error) {
      await fbConn.rollback();
      await this.audit.log({ syncId, tipo: 'UPLOAD', erro: error.message, inicio, fim: new Date() });
      throw error;
    } finally {
      fbConn.close();
    }
  }
}
```

---

## 🗂️ SCHEMA SQLITE LOCAL (Criação Inicial)

```sql
-- migrations/001_initial_schema.sql

-- Pedidos (c000056)
CREATE TABLE IF NOT EXISTS c000056 (
  numpedido INTEGER PRIMARY KEY,
  codcliente INTEGER NOT NULL,
  dtpedido DATE,
  dtentrega DATE,
  status VARCHAR(1),
  valor_total DECIMAL(15,2),
  observacao TEXT,
  DT_SINC_REC TIMESTAMP,     -- Preenchido ao receber do server
  DT_SINC_ENV TIMESTAMP,     -- Do server (referência)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_c000056_cliente ON c000056(codcliente);
CREATE INDEX IF NOT EXISTS idx_c000056_sync_rec ON c000056(DT_SINC_REC);

-- Itens do Pedido (c000057)
CREATE TABLE IF NOT EXISTS c000057 (
  numpedido INTEGER NOT NULL,
  item INTEGER NOT NULL,
  codproduto INTEGER NOT NULL,
  quantidade DECIMAL(15,3),
  peso_liquido DECIMAL(15,3),
  peso_bruto DECIMAL(15,3),
  valor_unitario DECIMAL(15,4),
  valor_total DECIMAL(15,2),
  PRIMARY KEY (numpedido, item)
);

CREATE INDEX IF NOT EXISTS idx_c000057_produto ON c000057(codproduto);

-- Clientes (c000007)
CREATE TABLE IF NOT EXISTS c000007 (
  codcliente INTEGER PRIMARY KEY,
  razao_social VARCHAR(100),
  nome_fantasia VARCHAR(100),
  cnpj_cpf VARCHAR(18),
  endereco VARCHAR(200),
  cidade VARCHAR(50),
  uf CHAR(2),
  telefone VARCHAR(20),
  email VARCHAR(100),
  ativo CHAR(1) DEFAULT 'S'
);

-- Produtos (c000025)
CREATE TABLE IF NOT EXISTS c000025 (
  codproduto INTEGER PRIMARY KEY,
  descricao VARCHAR(100),
  unidade VARCHAR(5),
  ncm VARCHAR(10),
  cest VARCHAR(7),
  peso_liquido DECIMAL(15,3),
  peso_bruto DECIMAL(15,3),
  ativo CHAR(1) DEFAULT 'S'
);

-- Embarques (gerados no mobile)
CREATE TABLE IF NOT EXISTS embarque (
  numembarque INTEGER PRIMARY KEY AUTOINCREMENT,
  dtembarque DATE NOT NULL,
  codcliente INTEGER NOT NULL,
  placa_veiculo VARCHAR(10),
  motorista VARCHAR(100),
  observacao TEXT,
  status CHAR(1) DEFAULT 'N',  -- 'N' = Novo, 'S' = Sincronizado
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_embarque_status ON embarque(status);
CREATE INDEX IF NOT EXISTS idx_embarque_cliente ON embarque(codcliente);

-- Caixas do Embarque
CREATE TABLE IF NOT EXISTS embarquecx (
  numembarque INTEGER NOT NULL,
  item INTEGER NOT NULL,
  codproduto INTEGER NOT NULL,
  quantidade INTEGER,
  peso_liquido DECIMAL(15,3),
  peso_bruto DECIMAL(15,3),
  lote VARCHAR(20),
  validade DATE,
  status CHAR(1) DEFAULT 'N',  -- 'N' = Novo, 'S' = Sincronizado
  PRIMARY KEY (numembarque, item)
);

CREATE INDEX IF NOT EXISTS idx_embarquecx_status ON embarquecx(status);
CREATE INDEX IF NOT EXISTS idx_embarquecx_produto ON embarquecx(codproduto);

-- Auditoria de Sync
CREATE TABLE IF NOT EXISTS sync_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sync_id TEXT UNIQUE NOT NULL,
  tipo TEXT NOT NULL,           -- 'DOWNLOAD' | 'UPLOAD'
  inicio TIMESTAMP NOT NULL,
  fim TIMESTAMP,
  qtd_registros INTEGER DEFAULT 0,
  erro TEXT,
  usuario TEXT
);

CREATE INDEX IF NOT EXISTS idx_sync_audit_tipo ON sync_audit(tipo);
CREATE INDEX IF NOT EXISTS idx_sync_audit_data ON sync_audit(inicio);
```

---

## ✅ CHECKLIST DE IMPLEMENTAÇÃO

| # | Item | Status | Prioridade |
|---|------|--------|------------|
| 1 | Configurar conexões Firebird + SQLite | ⬜ | 🔴 Crítico |
| 2 | Criar schema SQLite (migrations) | ⬜ | 🔴 Crítico |
| 3 | Implementar DownloadService (c000056 → c000057 → aux) | ⬜ | 🔴 Crítico |
| 4 | Implementar UploadService (embarque → embarquecx) | ⬜ | 🔴 Crítico |
| 5 | Regra: c000057 só baixa se c000056 baixou | ⬜ | 🔴 Crítico |
| 6 | Regra: status 'N'/'S' no embarque local | ⬜ | 🔴 Crítico |
| 7 | Regra: DT_SINC_REC local no download | ⬜ | 🔴 Crítico |
| 8 | Regra: DT_SINC_REC server no upload | ⬜ | 🔴 Crítico |
| 9 | Regra: DT_SINC_ENV server no c000056 | ⬜ | 🟡 Alto |
| 10 | Transação distribuída (Saga pattern) | ⬜ | 🔴 Crítico |
| 11 | Lock/mutex para sync concorrente | ⬜ | 🟡 Alto |
| 12 | Tratamento de erros + rollback | ⬜ | 🔴 Crítico |
| 13 | Logs de auditoria completos | ⬜ | 🟡 Alto |
| 14 | API REST endpoints (/sync/download, /sync/upload) | ⬜ | 🔴 Crítico |
| 15 | Auto-sync background (node-cron) | ⬜ | 🟡 Alto |
| 16 | Testes de integração (mock Firebird) | ⬜ | 🟢 Médio |
| 17 | Documentação da API (Swagger/OpenAPI) | ⬜ | 🟢 Médio |

---

## 🔧 CONFIGURAÇÕES CONFIRMADAS PELO USUÁRIO

- **Firebird**: Roda no mesmo servidor da API Node.js
- **Nomes das tabelas**: Iguais no Firebird e SQLite (c000056, c000057, c000007, c000025, embarque, embarquecx)
- **Filtro de clientes**: Baixa todos que não existem no SQLite local
- **Modo de sync**: Duas opções - Manual (botão) + Automático (background)
- **Pasta do backend**: `backend/` na raiz do projeto

---

## 📅 Próximos Passos de Implementação

1. Criar estrutura de pastas `backend/`
2. Inicializar `package.json` com dependências
3. Configurar `.env.example` e `.env`
4. Criar conexões Firebird e SQLite
5. Criar migrations SQLite
6. Implementar repositories
7. Implementar services (download, upload, auto-sync, audit)
8. Implementar routes e middleware
9. Criar entry point (server.js)
10. Testar integração