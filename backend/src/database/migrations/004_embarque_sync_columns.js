// @fn
// MIGRATION 004: Garante colunas de sincronismo nas tabelas embarque/embarquecx
//
// A migration 003 documentava que deveria adicionar `dt_sinc_rec` em
// `embarque` e `embarquecx`, mas a SQL puro criava apenas os índices sem
// adicionar as colunas. O SQLite não tem "ADD COLUMN IF NOT EXISTS", então
// essa migration verifica cada coluna antes de adicioná-la, permitindo
// reaplicação segura em bancos já existentes.
//
// Colunas garantidas:
//   embarque    .dt_sinc_rec  TIMESTAMP  -- DT_SINC_REC do Firebird ao receber upload
//   embarquecx  .dt_sinc_rec  TIMESTAMP  -- DT_SINC_REC do Firebird ao receber upload
// Índices criados após as colunas existirem
export default function migrate004(db) {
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

  addColumnIfMissing('embarque', 'dt_sinc_rec', 'TIMESTAMP');
  addColumnIfMissing('embarquecx', 'dt_sinc_rec', 'TIMESTAMP');

  // Cria índices após garantir que as colunas existem
  db.exec(`CREATE INDEX IF NOT EXISTS idx_embarque_dt_sinc_rec ON embarque(dt_sinc_rec)`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_embarquecx_dt_sinc_rec ON embarquecx(dt_sinc_rec)`);
}