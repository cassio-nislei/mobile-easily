// @fn
// MIGRATION 019: Adiciona codfilial e usa_balanca no estoque local (c000100)
//
// O espelho local da c000100 do Firebird recebe:
// - codfilial: filial de origem do saldo (padrão '000001')
// - usa_balanca: marcador do filtro do download ('1' = sincronizado)
//
// SQLite não tem "ADD COLUMN IF NOT EXISTS", então verifica a coluna antes de
// adicioná-la, permitindo reaplicação segura em bancos já existentes.
export default function migrate019(db) {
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

  addColumnIfMissing('c000100', 'codfilial', "TEXT DEFAULT '000001'");
  addColumnIfMissing('c000100', 'usa_balanca', "CHAR(1) DEFAULT '0'");

  // Linhas já existentes não têm filial preenchida
  db.exec(`UPDATE c000100 SET codfilial = '000001' WHERE codfilial IS NULL OR codfilial = ''`);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_c000100_usa_balanca ON c000100(usa_balanca)`);
}
