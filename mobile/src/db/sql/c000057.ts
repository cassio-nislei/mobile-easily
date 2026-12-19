/**
 * Conteúdo 1:1 de frontend/src/db/sql/c000057.sql (protótipo web).
 * Convertido mecanicamente para módulo TS — o SQL não foi alterado.
 */
export default `-- Tabela de itens de pedido C000057 — espelho da estrutura do ERP (Firebird),
-- adaptada para SQLite pela migration v6. Cada linha é um item de um pedido
-- da C000056: CODIGO guarda o código do pedido pai e ITEM a numeração
-- sequencial do item dentro do pedido.
-- Conversões: VARCHAR -> TEXT, NUMERIC(15,3) mantido (afinidade NUMERIC),
-- INTEGER mantido, domínio OBS_ORCAMENTO (= VARCHAR(60)) -> TEXT.
-- Defaults preservados (PCS 0, UNIDNEG '000001').
-- Chave primária composta (CODIGO, ITEM): a DDL original não declarava PK;
-- o item é único por pedido + numeração, o que habilita upsert (ON CONFLICT).
CREATE TABLE IF NOT EXISTS C000057 (
  CODPRODUTO     TEXT,
  PRODUTO        TEXT,
  UNIDADE        TEXT,
  QTDE           NUMERIC(15,3),
  UNITARIO       NUMERIC(15,3),
  DESCONTO       NUMERIC(15,3),
  ACRESCIMO      NUMERIC(15,3),
  TOTAL          NUMERIC(15,3),
  CODORCAMENTO   TEXT,
  CODBARRA       TEXT,
  NCM            TEXT,
  LOTE           TEXT,
  IND            INTEGER,
  NUMERACAO      TEXT,
  CST            TEXT,
  ICMS           TEXT,
  CFOP           TEXT,
  ALIQUOTA       NUMERIC(15,3),
  CODGRADE       TEXT,
  TIPO           INTEGER,
  SERIAL         TEXT,
  ITEM           TEXT NOT NULL,
  TERMINAL       TEXT,
  CODSUBGRUPO    TEXT,
  PISCOFINS      TEXT,
  SERIAL_CODINT  TEXT,
  GRADE_CODINT   TEXT,
  CODIGO         TEXT NOT NULL,
  OBS            TEXT,
  XITEM          TEXT,
  XPED           TEXT,
  PCS            INTEGER DEFAULT 0,
  UNIDNEG        TEXT DEFAULT '000001',
  PRIMARY KEY (CODIGO, ITEM)
)
`;
