-- ===========================================
-- MIGRATION 003: Adiciona colunas do Firebird nas tabelas embarque/embarquecx
-- ===========================================

-- Habilita foreign keys
PRAGMA foreign_keys = OFF;

-- ===========================================
-- EMBARQUE: adicionar colunas do Firebird (idempotente)
-- ===========================================

-- Embarque columns to add (Firebird schema)
-- codigo, codped, romaneio, placa, dataemissao, datavencimento,
-- codigoproduto, codigocliente, qtdepc, qtdecx, qtdekg, tipolancamento,
-- gtinfrigo, consilia, alpha, usuario, hora, codempresa, setor,
-- tipo, cod_produto, valor, rastreia, flag, marca, unidneg, dt_sinc_rec

-- EmbarqueCX columns to add (same Firebird schema)

-- ===========================================
-- Criação de tabelas c000100 (estoque) e c000000 (sequências)
-- ===========================================
CREATE TABLE IF NOT EXISTS c000100 (
  codproduto INTEGER PRIMARY KEY,
  saldo_atual DECIMAL(15,3) DEFAULT 0,
  saldo_reservado DECIMAL(15,3) DEFAULT 0,
  saldo_disponivel DECIMAL(15,3) DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_c000100_saldo ON c000100(saldo_atual);

CREATE TABLE IF NOT EXISTS c000000 (
  codigo VARCHAR(6) PRIMARY KEY,
  tabela VARCHAR(30) NOT NULL,
  sequencia INTEGER DEFAULT 0,
  unidneg VARCHAR(10) DEFAULT '000001'
);

INSERT OR IGNORE INTO c000000 (codigo, tabela, sequencia, unidneg)
VALUES ('c000032', 'C000032_INS', 0, '000001');

-- ===========================================
-- Índices para as colunas de sincronismo (criados em 004 após adicionar colunas)
-- ===========================================
PRAGMA foreign_keys = ON;