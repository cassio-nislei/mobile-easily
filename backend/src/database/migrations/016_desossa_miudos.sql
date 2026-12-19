-- ===========================================
-- MIGRATION 016: Tabelas DESOSSA e MIUDOS
-- ===========================================
-- Tabelas de controle de operações de desossa e miudos do frigorífico.
-- Espelho local (SQLite) dos respectivos tables do Firebird server.
-- Campos:
--   CODIGO    -> INTEGER
--   STATUS    -> CHAR(1)
--   IDFK      -> SMALLINT
--   MARCAS    -> CHAR(1)
-- ===========================================

-- ===========================================
-- TABELA: desossa - Lancamentos de desossa
-- ===========================================
CREATE TABLE IF NOT EXISTS desossa (
  CODIGO         INTEGER PRIMARY KEY,
  DATAATUAL      DATE,
  DATAEMISSAO    DATE,
  CODIGOPRODUTO  VARCHAR(6),
  TURNO          INTEGER,
  QTDEPC         INTEGER,
  QTDEKG         REAL,
  QTDECX         INTEGER,
  LANCAMENTO     CHAR(1),
  HORA           TIME,
  GTINFRIGO      VARCHAR(40),
  USUARIO        VARCHAR(30),
  STATUS         CHAR(1),
  TIPO           SMALLINT,
  COD_PRODUTO    INTEGER,
  MARCA          CHAR(1),
  LOTE           VARCHAR(20) DEFAULT 0,
  ESTOQUE        INTEGER,
  DATAALTEROU    DATE,
  HORAALTEROU    TIME,
  QTDEKG_ANT     REAL,
  CONCILIADO     INTEGER DEFAULT 0,
  UNITARIO       NUMERIC(15,2),
  VALOR          NUMERIC(15,2),
  UNIDNEG        VARCHAR(10) DEFAULT '000001'
);

CREATE INDEX IF NOT EXISTS idx_desossa_dataemissao ON desossa(DATAEMISSAO);
CREATE INDEX IF NOT EXISTS idx_desossa_codigoproduto ON desossa(CODIGOPRODUTO);
CREATE INDEX IF NOT EXISTS idx_desossa_status ON desossa(STATUS);
CREATE INDEX IF NOT EXISTS idx_desossa_marca ON desossa(MARCA);
CREATE INDEX IF NOT EXISTS idx_desossa_cod_produto ON desossa(COD_PRODUTO);

-- ===========================================
-- TABELA: miudos - Lancamentos de miudos
-- ===========================================
CREATE TABLE IF NOT EXISTS miudos (
  CODIGO         INTEGER PRIMARY KEY NOT NULL,
  DATAATUAL      DATE,
  DATAEMISSAO    DATE,
  CODIGOPRODUTO  VARCHAR(6),
  TURNO          INTEGER,
  QTDEPC         INTEGER,
  QTDEKG         REAL,
  QTDECX         INTEGER,
  LANCAMENTO     CHAR(1),
  HORA           TIME,
  GTINFRIGO      VARCHAR(40),
  USUARIO        VARCHAR(30),
  STATUS         CHAR(1),
  TIPO           SMALLINT,
  COD_PRODUTO    INTEGER,
  MARCA          CHAR(1),
  LOTE           VARCHAR(20) DEFAULT 0,
  ESTOQUE        INTEGER,
  DATAALTEROU    DATE,
  HORAALTEROU    TIME,
  QTDEKG_ANT     REAL,
  CODCONTRATO    INTEGER,
  UNITARIO       NUMERIC(15,2),
  VALOR          NUMERIC(15,2),
  CONCILIADO     INTEGER DEFAULT 0,
  UNIDNEG        VARCHAR(10) DEFAULT '000001'
);

CREATE INDEX IF NOT EXISTS idx_miudos_dataemissao ON miudos(DATAEMISSAO);
CREATE INDEX IF NOT EXISTS idx_miudos_codigoproduto ON miudos(CODIGOPRODUTO);
CREATE INDEX IF NOT EXISTS idx_miudos_status ON miudos(STATUS);
CREATE INDEX IF NOT EXISTS idx_miudos_marca ON miudos(MARCA);
CREATE INDEX IF NOT EXISTS idx_miudos_cod_produto ON miudos(COD_PRODUTO);
CREATE INDEX IF NOT EXISTS idx_miudos_codcontrato ON miudos(CODCONTRATO);
