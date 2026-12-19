-- ===========================================
-- MIGRATION 001: Schema Inicial SQLite Local
-- Sistema de Pesagem de Expedição - Frigorífico
-- ===========================================

-- Habilita foreign keys
PRAGMA foreign_keys = ON;

-- ===========================================
-- TABELA: c000056 - Pedidos/Cabeçalho
-- ===========================================
CREATE TABLE IF NOT EXISTS c000056 (
  numpedido INTEGER PRIMARY KEY,
  codcliente INTEGER NOT NULL,
  dtpedido DATE,
  dtentrega DATE,
  status VARCHAR(1),
  valor_total DECIMAL(15,2),
  observacao TEXT,
  DT_SINC_REC TIMESTAMP,     -- Preenchido no SQLite local ao receber do server
  DT_SINC_ENV TIMESTAMP,     -- Do Firebird server (referência para delta sync)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_c000056_cliente ON c000056(codcliente);
CREATE INDEX IF NOT EXISTS idx_c000056_sync_rec ON c000056(DT_SINC_REC);
CREATE INDEX IF NOT EXISTS idx_c000056_sync_env ON c000056(DT_SINC_ENV);

-- ===========================================
-- TABELA: c000057 - Itens do Pedido
-- ===========================================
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
CREATE INDEX IF NOT EXISTS idx_c000057_numpedido ON c000057(numpedido);

-- ===========================================
-- TABELA: c000007 - Clientes
-- ===========================================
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

CREATE INDEX IF NOT EXISTS idx_c000007_ativo ON c000007(ativo);

-- ===========================================
-- TABELA: c000025 - Produtos
-- ===========================================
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

CREATE INDEX IF NOT EXISTS idx_c000025_ativo ON c000025(ativo);
CREATE INDEX IF NOT EXISTS idx_c000025_descricao ON c000025(descricao);

-- ===========================================
-- TABELA: embarque - Embarques (gerados no mobile)
-- ===========================================
CREATE TABLE IF NOT EXISTS embarque (
  numembarque INTEGER PRIMARY KEY AUTOINCREMENT,
  dtembarque DATE NOT NULL,
  codcliente INTEGER NOT NULL,
  placa_veiculo VARCHAR(10),
  motorista VARCHAR(100),
  observacao TEXT,
  status CHAR(1) DEFAULT 'N',  -- 'N' = Novo/Pendente, 'S' = Sincronizado
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_embarque_status ON embarque(status);
CREATE INDEX IF NOT EXISTS idx_embarque_cliente ON embarque(codcliente);
CREATE INDEX IF NOT EXISTS idx_embarque_data ON embarque(dtembarque);

-- ===========================================
-- TABELA: embarquecx - Caixas do Embarque
-- ===========================================
CREATE TABLE IF NOT EXISTS embarquecx (
  numembarque INTEGER NOT NULL,
  item INTEGER NOT NULL,
  codproduto INTEGER NOT NULL,
  quantidade INTEGER,
  peso_liquido DECIMAL(15,3),
  peso_bruto DECIMAL(15,3),
  lote VARCHAR(20),
  validade DATE,
  status CHAR(1) DEFAULT 'N',  -- 'N' = Novo/Pendente, 'S' = Sincronizado
  PRIMARY KEY (numembarque, item)
);

CREATE INDEX IF NOT EXISTS idx_embarquecx_status ON embarquecx(status);
CREATE INDEX IF NOT EXISTS idx_embarquecx_produto ON embarquecx(codproduto);
CREATE INDEX IF NOT EXISTS idx_embarquecx_numembarque ON embarquecx(numembarque);

-- ===========================================
-- TABELA: sync_audit - Auditoria de Sincronismo
-- ===========================================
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
CREATE INDEX IF NOT EXISTS idx_sync_audit_sync_id ON sync_audit(sync_id);

-- ===========================================
-- TRIGGERS para updated_at automático
-- ===========================================
CREATE TRIGGER IF NOT EXISTS trg_c000056_updated_at
AFTER UPDATE ON c000056
BEGIN
  UPDATE c000056 SET updated_at = CURRENT_TIMESTAMP WHERE numpedido = NEW.numpedido;
END;

CREATE TRIGGER IF NOT EXISTS trg_embarque_updated_at
AFTER UPDATE ON embarque
BEGIN
  UPDATE embarque SET updated_at = CURRENT_TIMESTAMP WHERE numembarque = NEW.numembarque;
END;