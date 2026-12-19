const Database = require("better-sqlite3");
const db = new Database("data/local.db");
db.exec("INSERT OR IGNORE INTO c000000 (codigo, tabela, sequencia, unidneg) VALUES ('c000032', 'C000032_INS', 0, '000001')");
console.log("c000000 seed - OK");
console.log("c000000:", db.prepare("SELECT * FROM c000000").all());