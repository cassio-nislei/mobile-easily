// Descobrir charset do banco e bytes armazenados — pode ser deletado.
const fb = require('node-firebird');
const config = {
  host: 'localhost', port: 3050,
  database: 'C:/Easily_ERP/Server/BD/BASE.FDB',
  user: 'sysdba', password: 'masterkey',
  lowercase_keys: false, namedPlaceholders: true,
};

fb.attach(config, (err, db) => {
  if (err) { console.error('CONNECT ERROR:', err.message); process.exit(1); }
  const queries = [
    ['default charset', "SELECT RDB$CHARACTER_SET_ID AS CS FROM RDB$DATABASE"],
    ['charset name', "SELECT CS.CHARACTER_SET_NAME AS NOME, CS.BYTES_PER_CHARACTER AS BPC FROM RDB$CHARACTER_SETS CS WHERE CS.CHARACTER_SET_ID = (SELECT RDB$CHARACTER_SET_ID FROM RDB$DATABASE)"],
    ['NOME byte ascii 16..17', "SELECT ASCII_VAL(SUBSTRING(NOME FROM 16 FOR 1)) AS B16, ASCII_VAL(SUBSTRING(NOME FROM 17 FOR 1)) AS B17 FROM PR_MAPAS_ESTOQUE"],
  ];
  let i = 0;
  function next() {
    if (i >= queries.length) { db.detach(); process.exit(0); }
    const [label, sql] = queries[i++];
    db.query(sql, (e, rows) => {
      if (e) { console.error(`[${label}] ERROR:`, e.message); }
      else console.log(`[${label}]`, JSON.stringify(rows));
      next();
    });
  }
  next();
});
