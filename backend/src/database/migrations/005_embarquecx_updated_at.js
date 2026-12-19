// @fn
// MIGRATION 005: Adiciona coluna updated_at na tabela embarquecx
//
// A migration 001 criou o trigger trg_embarquecx_updated_at que referencia
// a coluna updated_at, mas a tabela embarquecx foi criada SEM essa coluna.
// Isso causa erro "no such column: updated_at" ao fazer UPDATE na tabela.
//
// SQLite não permite DEFAULT não-constante em ALTER TABLE, então adicionamos
// sem default e o trigger cuidará de preencher.
export default function migrate005(db) {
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

  // Adiciona updated_at (sem default - o trigger preenche)
  addColumnIfMissing('embarquecx', 'updated_at', 'TIMESTAMP');
}