// @fn
// MIGRATION 017: Adiciona usa_balanca em produtos
//
// Coluna para filtrar produtos que usam balança no download do Firebird.
// Valor: '1' = usa balança, '0' = não usa (padrão do Firebird)
//
// SQLite não tem "ADD COLUMN IF NOT EXISTS", então verifica a coluna antes de
// adicioná-la, permitindo reaplicação segura em bancos já existentes.
export default function migrate017(db) {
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

  addColumnIfMissing('c000025', 'usa_balanca', "CHAR(1) DEFAULT '0'");

  db.exec(`CREATE INDEX IF NOT EXISTS idx_c000025_usa_balanca ON c000025(usa_balanca)`);
}
