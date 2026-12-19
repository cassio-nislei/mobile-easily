// @fn
// MIGRATION 008: Cria as colunas espelho do ERP em embarque/embarquecx
//
// A migration 003 documentou as colunas do Firebird mas nunca as criou.
// O INSERT do download (embarqueDownloadRepository.insertEmbarquesBatch)
// referenciava colunas inexistentes — "table embarque has no column named
// codigo" — e o passo 7 do /sync/download falhava após baixar pedidos.
//
// SQLite não tem "ADD COLUMN IF NOT EXISTS", então cada coluna é
// verificada antes de ser adicionada (reaplicação segura em bancos
// existentes). Nomes/tipos seguem o contrato do mobileSyncConverter
// (FIELD_DEFINITIONS) e os comentários da migration 003.
export default function migrate008(db) {
  const addColumnIfMissing = (table, column, type) => {
    const exists = db
      .prepare(`PRAGMA table_info(${table})`)
      .all()
      .some((c) => c.name === column);

    if (exists) {
      return;
    }

    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  };

  // Colunas espelho do ERP (tabela local recebe o valor bruto do Firebird)
  const ERP_COLUMNS = [
    ['codigo', 'TEXT'],
    ['codpedido', 'TEXT'],
    ['romaneio', 'TEXT'],
    ['placa', 'TEXT'],
    ['dataemissao', 'TEXT'],
    ['datavencimento', 'TEXT'],
    ['codigoproduto', 'TEXT'],
    ['codigocliente', 'TEXT'],
    ['qtdepc', 'NUMERIC'],
    ['qtdecx', 'NUMERIC'],
    ['qtdekg', 'NUMERIC'],
    ['tipolancamento', 'TEXT'],
    ['gtinfrigo', 'TEXT'],
    ['consilia', 'TEXT'],
    ['alpha', 'TEXT'],
    ['usuario', 'TEXT'],
    ['hora', 'TEXT'],
    ['codempresa', 'NUMERIC'],
    ['setor', 'NUMERIC'],
    ['tipo', 'TEXT'],
    ['cod_produto', 'NUMERIC'],
    ['valor', 'NUMERIC'],
    ['rastreia', 'TEXT'],
    ['flag', 'NUMERIC'],
    ['marca', 'TEXT'],
    ['unidneg', 'TEXT'],
  ];

  for (const [column, type] of ERP_COLUMNS) {
    addColumnIfMissing('embarque', column, type);
    addColumnIfMissing('embarquecx', column, type);
  }

  // embarquecx nasceu sem created_at (a 005 só adicionou updated_at),
  // mas o INSERT do download grava a coluna.
  addColumnIfMissing('embarquecx', 'created_at', 'TIMESTAMP');

  // Deduplicação do download: um novo download só processa linhas cujo
  // codigo ainda não existe localmente (idempotência do C000032_INS).
  db.exec(`CREATE INDEX IF NOT EXISTS idx_embarque_codigo ON embarque(codigo)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_embarquecx_codigo ON embarquecx(codigo)`);
}
