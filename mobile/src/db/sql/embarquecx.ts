/**
 * Conteúdo 1:1 de frontend/src/db/sql/embarquecx.sql (protótipo web).
 * Convertido mecanicamente para módulo TS — o SQL não foi alterado.
 */
export default `-- Tabela de lançamento de expedição de miúdos EMBARQUECX — espelho da
-- estrutura do ERP (Firebird), adaptada para SQLite pela migration v8.
-- Estrutura idêntica à EMBARQUE (quartos bovino): mesmas 27 colunas e
-- tipos, mudando apenas a tabela (categoria de produto expedida).
-- Conversões: VARCHAR/CHAR -> TEXT, DATE -> TEXT (ISO 8601), TIME -> TEXT
-- (HH:MM:SS), FLOAT -> REAL. Domínios: CODIGO -> INTEGER, CODSETOR (SMALLINT)
-- -> INTEGER, CASSIFICADO (CHAR(1)) -> TEXT, VALOR (FLOAT) -> REAL,
-- RASTREIA (VARCHAR(200)) -> TEXT, FLAG (INTEGER DEFAULT 0) -> INTEGER
-- DEFAULT 0, STATUS (CHAR(1)) -> TEXT. CHARACTER SET ISO8859_1 é irrelevante
-- no SQLite (UTF-8 nativo). Grafia original preservada: DATAVENCIMETO.
-- CODIGO recebe INTEGER PRIMARY KEY (alias do rowid): o NOT NULL explícito
-- do ERP fica implícito (o rowid nunca é nulo após o INSERT) e um INSERT
-- com CODIGO nulo/omitido atribui automaticamente o próximo código.
CREATE TABLE IF NOT EXISTS EMBARQUECX (
  CODIGO          INTEGER PRIMARY KEY,
  CODPEDIDO       TEXT,
  ROMANEIO        TEXT,
  PLACA           TEXT,
  DATAEMISSAO     TEXT,
  DATAVENCIMETO   TEXT,
  CODIGOPRODUTO   TEXT,
  CODIGOCLIENTE   TEXT,
  QTDEPC          INTEGER,
  QTDECX          INTEGER,
  QTDEKG          REAL,
  TIPOLANCAMENTO  TEXT,
  GTINFRIGO       TEXT,
  CONSILIA        TEXT,
  ALPHA           TEXT,
  USUARIO         TEXT,
  STATUS          TEXT,
  HORA            TEXT,
  CODEMPRESA      INTEGER,
  SETOR           INTEGER,
  TIPO            TEXT,
  COD_PRODUTO     INTEGER,
  VALOR           REAL,
  RASTREIA        TEXT,
  FLAG            INTEGER DEFAULT 0,
  MARCA           TEXT,
  UNIDNEG         TEXT DEFAULT '000001'
)
`;
