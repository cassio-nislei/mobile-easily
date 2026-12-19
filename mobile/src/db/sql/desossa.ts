/**
 * Conteúdo 1:1 do backend/backend/src/database/migrations/016_desossa_miudos.sql.
 * Tabela DESOSSA — lançamentos de desossa do frigorífico (ENTRADA de estoque).
 * Espelho da estrutura do Firebird, adaptada para SQLite pela migration v15.
 * Conversões: VARCHAR/CHAR -> TEXT, DATE -> TEXT (ISO 8601), TIME -> TEXT
 * (HH:MM:SS), REAL/NUMERIC -> REAL, INTEGER -> INTEGER.
 * CODIGO recebe INTEGER PRIMARY KEY (alias do rowid): INSERT com CODIGO
 * nulo/omitido atribui automaticamente o próximo código sequencial.
 */
export default `-- Tabela de lançamento de desossa — espelho do Firebird, adaptada para SQLite.
-- Desossa/miudos são ENTRADA no Firebird (sem relação com embarque, que é saída).
-- CODIGO recebe INTEGER PRIMARY KEY (alias do rowid): INSERT com CODIGO
-- nulo/omitido atribui automaticamente o próximo código sequencial.
CREATE TABLE IF NOT EXISTS desossa (
  CODIGO         INTEGER PRIMARY KEY,
  DATAATUAL      TEXT,
  DATAEMISSAO    TEXT,
  CODIGOPRODUTO  TEXT,
  TURNO          INTEGER,
  QTDEPC         INTEGER,
  QTDEKG         REAL,
  QTDECX         INTEGER,
  LANCAMENTO     TEXT,
  HORA           TEXT,
  GTINFRIGO      TEXT,
  USUARIO        TEXT,
  STATUS         TEXT,
  TIPO           INTEGER,
  COD_PRODUTO    INTEGER,
  MARCA          TEXT,
  LOTE           TEXT DEFAULT '0',
  ESTOQUE        INTEGER,
  DATAALTEROU    TEXT,
  HORAALTEROU    TEXT,
  QTDEKG_ANT     REAL,
  CONCILIADO     INTEGER DEFAULT 0,
  UNITARIO       REAL,
  VALOR          REAL,
  UNIDNEG        TEXT DEFAULT '000001',
  dt_sinc_rec    TEXT
)
`;
