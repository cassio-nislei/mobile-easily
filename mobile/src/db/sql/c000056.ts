/**
 * Conteúdo 1:1 de frontend/src/db/sql/c000056.sql (protótipo web).
 * Convertido mecanicamente para módulo TS — o SQL não foi alterado.
 */
export default `-- Tabela de pedidos C000056 — espelho da estrutura do ERP (Firebird),
-- adaptada para SQLite pela migration v6.
-- Conversões: VARCHAR/CHAR -> TEXT, TIMESTAMP/DATE -> TEXT (ISO 8601),
-- NUMERIC(15,3) mantido (afinidade NUMERIC), BLOB SUB_TYPE 0 -> BLOB,
-- INTEGER mantido. Defaults preservados (AUTORIZADO '0', UNIDNEG '000001').
-- CODIGO recebe PRIMARY KEY (chave lógica do pedido no ERP).
CREATE TABLE IF NOT EXISTS C000056 (
  CODIGO            TEXT NOT NULL PRIMARY KEY,
  DATA              TEXT,
  CODCLIENTE        TEXT,
  CODVENDEDOR       TEXT,
  SUBTOTAL          NUMERIC(15,3),
  DESCONTO          NUMERIC(15,3),
  ACRESCIMO         NUMERIC(15,3),
  TOTAL             NUMERIC(15,3),
  OBS1              TEXT,
  OBS2              TEXT,
  OBS3              TEXT,
  OBS4              TEXT,
  CODNF             TEXT,
  CODVENDA          TEXT,
  GERA_NF           INTEGER,
  QTDE_MESES        INTEGER,
  CONDPAGTOCLIENTE  TEXT,
  PEND_ENTRADA      INTEGER,
  PEND_CHEQUE       INTEGER,
  PEND_CARTAO       INTEGER,
  STATUS            TEXT,
  AUTORIZADO        TEXT DEFAULT '0',
  RESP              TEXT,
  ANDAMENTO         TEXT,
  DT_PREVISTA       TEXT,
  PLATAFORMA        TEXT,
  NOME_VENDEDOR     TEXT,
  ENTRADA           NUMERIC(15,3),
  DT_SINC_ENV       TEXT,
  DT_SIN_REC        TEXT,
  ASSINA            BLOB,
  CLIENTE_FOTO      BLOB,
  UNIDNEG           TEXT DEFAULT '000001',
  CODCLIENTEABATE   INTEGER
)
`;
