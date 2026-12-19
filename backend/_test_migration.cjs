const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const db = new Database('/tmp/test_migration.db', { fileMustExist: false });
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

const sql = fs.readFileSync(path.join('src/database/migrations/016_desossa_miudos.sql'), 'utf-8');

try {
  db.exec(sql);
  console.log('Migration executada com sucesso');

  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('desossa','miudos') ORDER BY name").all();
  console.log('Tabelas criadas:', tables.map(t => t.name));

  for (const t of tables) {
    const cols = db.prepare(`PRAGMA table_info(${t.name})`).all();
    console.log(`\n--- ${t.name} (${cols.length} colunas) ---`);
    cols.forEach(c => console.log(`  ${c.name.padEnd(16)} ${c.type.padEnd(10)} pk=${c.pk} dflt=${c.dflt_value}`));
  }

  const idx = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name LIKE 'idx_%' ORDER BY name").all();
  console.log('\nIndexes criadas:', idx.map(i => i.name));

  db.prepare('INSERT INTO desossa (CODIGO, CODIGOPRODUTO, STATUS, MARCA, QTDEKG, VALOR) VALUES (?,?,?,?,?,?)').run(1, 'ABC123', 'A', 'X', 10.5, 100.00);
  db.prepare('INSERT INTO miudos (CODIGO, CODIGOPRODUTO, STATUS, MARCA, QTDEKG, VALOR, CODCONTRATO) VALUES (?,?,?,?,?,?,?)').run(2, 'DEF456', 'A', 'Y', 5.25, 50.00, 10);

  const desossaCount = db.prepare('SELECT COUNT(*) c FROM desossa').get();
  const miudosCount = db.prepare('SELECT COUNT(*) c FROM miudos').get();
  console.log('\nRegistos: desossa=' + desossaCount.c + ', miudos=' + miudosCount.c);

  const d = db.prepare('SELECT UNIDNEG, CONCILIADO, LOTE FROM desossa WHERE CODIGO=1').get();
  const m = db.prepare('SELECT UNIDNEG, CONCILIADO, LOTE FROM miudos WHERE CODIGO=2').get();
  console.log('Defaults desossa:', d);
  console.log('Defaults miudos:', m);

  console.log('\nTESTE PASSOU');
} catch (e) {
  console.error('ERRO:', e.message);
  process.exit(1);
} finally {
  db.close();
}
