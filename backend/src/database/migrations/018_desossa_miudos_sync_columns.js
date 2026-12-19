// @fn
// MIGRATION 018: Colunas de sincronismo para DESOSSA e MIUDOS
//
// Adiciona dt_sinc_rec (timestamp de recebimento local) nas tabelas
// A coluna STATUS já existe (criada na migration 016)
//
// SQLite não tem "ADD COLUMN IF NOT EXISTS", então verifica cada coluna antes
// de adicioná-la, permitindo reaplicação segura em bancos já existentes.
export default function migrate018(db) {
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

  db.exec('PRAGMA foreign_keys = OFF;');

  // ===========================================
  // TABELA: desossa - adicionar dt_sinc_rec
  // ===========================================
  addColumnIfMissing('desossa', 'dt_sinc_rec', 'TIMESTAMP');

  // Índice para performance de sync download
  db.exec(`CREATE INDEX IF NOT EXISTS idx_desossa_dt_sinc_rec ON desossa(dt_sinc_rec)`);

  // ===========================================
  // TABELA: miudos - adicionar dt_sinc_rec
  // ===========================================
  addColumnIfMissing('miudos', 'dt_sinc_rec', 'TIMESTAMP');

  // Índice para performance de sync download
  db.exec(`CREATE INDEX IF NOT EXISTS idx_miudos_dt_sinc_rec ON miudos(dt_sinc_rec)`);

  // Atualizar registros existentes: os que vieram do download (já têm dados completos) recebem timestamp
  db.exec(`
    UPDATE desossa SET dt_sinc_rec = datetime('now')
    WHERE CODIGO IS NOT NULL AND DATAEMISSAO IS NOT NULL;
  `);

  db.exec(`
    UPDATE miudos SET dt_sinc_rec = datetime('now')
    WHERE CODIGO IS NOT NULL AND DATAEMISSAO IS NOT NULL;
  `);

  db.exec('PRAGMA foreign_keys = ON;');
}
