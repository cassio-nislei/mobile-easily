/**
 * Conteúdo 1:1 de frontend/src/db/sql/c000100.sql (protótipo web).
 * Convertido mecanicamente para módulo TS — o SQL não foi alterado.
 */
export default `-- Tabela de estoque C000100 — espelho da estrutura do ERP (Firebird),
-- adaptada para SQLite pela migration v4.
-- Conversões: VARCHAR -> TEXT, TIMESTAMP/DATE/TIME -> TEXT (ISO 8601),
-- NUMERIC(15,4) mantido (afinidade NUMERIC), INTEGER mantido.
-- DEFAULT current_date/current_time são aceitos nativamente pelo SQLite
-- (avaliados em UTC); os demais defaults foram preservados.
-- Chave primária composta (CODPRODUTO, CODFILIAL): a DDL original não
-- declarava PK; o saldo de estoque é único por produto+filial, o que
-- habilita upsert (ON CONFLICT) e buscas indexadas.
CREATE TABLE IF NOT EXISTS C000100 (
  CODPRODUTO      TEXT NOT NULL,
  CODFILIAL       TEXT NOT NULL,
  ESTOQUE_INICIAL NUMERIC(15,4),
  ENTRADAS        NUMERIC(15,4),
  SAIDAS          NUMERIC(15,4),
  ESTOQUE_ATUAL   NUMERIC(15,4),
  ULTIMA_ENTRADA  TEXT,
  ULTIMA_SAIDA    TEXT,
  NOTA_FISCAL     TEXT,
  CODLOJA         INTEGER,
  DATAMOV         TEXT DEFAULT current_date,
  IDMOVLOJA       TEXT,
  CODEMPRESA      INTEGER DEFAULT 1,
  ESTOQUE_ANT     NUMERIC(15,4),
  ULTIMAALT       TEXT DEFAULT current_date,
  ULTIMAMOD       TEXT DEFAULT current_time,
  DIFERE          NUMERIC(15,4),
  CODIGO          INTEGER,
  IDONLINE        INTEGER,
  PCINICIAL       INTEGER DEFAULT 0,
  PCANTERIOR      INTEGER DEFAULT 0,
  PCENTRADA       INTEGER DEFAULT 0,
  PCSAIDA         INTEGER DEFAULT 0,
  PCESTOQUEATUAL  INTEGER DEFAULT 0,
  IND_EST         INTEGER DEFAULT 0,
  COD_PART        TEXT,
  UNIDNEG         TEXT DEFAULT '000001',
  PRIMARY KEY (CODPRODUTO, CODFILIAL)
)
`;
