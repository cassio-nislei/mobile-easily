import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';

const require = createRequire(import.meta.url);
const aqui = dirname(fileURLToPath(import.meta.url));
const caminhoWasm = require.resolve('sql.js/dist/sql-wasm.wasm');

const SQL = await initSqlJs({ locateFile: () => caminhoWasm });
const db = new SQL.Database();
db.run('PRAGMA user_version = 12');

const arquivos = [
  'c000007.sql', 'c000100.sql', 'c000025.sql', 'c000056.sql', 'c000057.sql',
  'embarque.sql', 'embarquecx.sql',
  'seed_c000007.sql', 'seed_c000100.sql', 'seed_c000025.sql',
  'seed_c000056.sql', 'seed_c000057.sql',
];
for (const f of arquivos) {
  db.run(readFileSync(resolve(aqui, '../src/db/sql/' + f), 'utf8'));
}

const sql = `SELECT c000056.codigo AS PEDIDO, c000007.apelido AS CLIENTE, c000056.andamento AS ANDAMENTO, c000056.obs1 AS OBS1, (select count(c000057.codorcamento) from c000057 where c000057.codorcamento = c000056.codigo) as produtos, c000056.data AS DATA from c000056 inner join c000007 on c000056.codcliente = c000007.codigo ORDER BY c000056.codigo DESC LIMIT 100`;

const stmt = db.prepare(sql);
const linhas = [];
while (stmt.step()) linhas.push(stmt.getAsObject());
stmt.free();

console.log('Total pedidos na view:', linhas.length);
for (const l of linhas) {
  console.log(l);
}

const stmtFiltro = db.prepare(`SELECT c000056.codigo AS CODIGO, c000056.codcliente AS CODCLIENTE, c000056.data AS DATA FROM c000056 WHERE c000056.codigo = ?`);
stmtFiltro.bind(['000029']);
stmtFiltro.step();
const filtro = stmtFiltro.getAsObject();
stmtFiltro.free();
console.log('Filtro pesagem:', filtro);

// Simula um embarque já gravado para o pedido 000029 (CODPEDIDO = codigo do pedido)
const gtin = '00001701179023091538';
db.run('DELETE FROM EMBARQUE WHERE GTINFRIGO = ?', [gtin]);
db.run(
  `INSERT INTO EMBARQUE (CODPEDIDO, ROMANEIO, PLACA, DATAEMISSAO, DATAVENCIMETO,
    CODIGOPRODUTO, CODIGOCLIENTE, QTDEPC, QTDECX, QTDEKG, TIPOLANCAMENTO,
    GTINFRIGO, HORA, COD_PRODUTO)
   VALUES ('000029','000029','AAA1234','2026-09-27','2026-09-27',
    '000017','000017',1,1,17.90,'M',?, '10:30:00', 17)`,
  [gtin],
);

// Nova função: lista embarques do pedido selecionado (CODPEDIDO = codigo)
const stmtEmbarques = db.prepare(
  `SELECT * FROM EMBARQUE WHERE CODPEDIDO = ? ORDER BY DATAEMISSAO DESC, CODIGO DESC LIMIT ?`,
);
stmtEmbarques.bind(['000029', 100]);
const embarques = [];
while (stmtEmbarques.step()) embarques.push(stmtEmbarques.getAsObject());
stmtEmbarques.free();
console.log('Embarques do pedido 000029:', embarques.length, 'registro(s)');
console.log('  GTINFRIGO:', embarques[0]?.GTINFRIGO, '| CODIGO:', embarques[0]?.CODIGO);

// O produto (C000025) é encontrado pelo CODIGOPRODUTO do embarque
const stmtProd = db.prepare('SELECT PRODUTO FROM C000025 WHERE CODIGO = ?');
stmtProd.bind([embarques[0]?.CODIGOPRODUTO]);
stmtProd.step();
console.log('  Produto C000025:', stmtProd.getAsObject()?.PRODUTO);
stmtProd.free();

// Exclusão pelo GTINFRIGO (botão lixeira na lista)
const stmtAntes = db.prepare('SELECT COUNT(*) AS total FROM EMBARQUE WHERE GTINFRIGO = ?');
stmtAntes.bind([gtin]);
stmtAntes.step();
const qtdAntes = stmtAntes.getAsObject().total;
stmtAntes.free();
db.run('DELETE FROM EMBARQUE WHERE GTINFRIGO = ?', [gtin]);
const stmtDepois = db.prepare('SELECT COUNT(*) AS total FROM EMBARQUE WHERE GTINFRIGO = ?');
stmtDepois.bind([gtin]);
stmtDepois.step();
const qtdDepois = stmtDepois.getAsObject().total;
stmtDepois.free();
console.log('  Exclusão pelo gtin:', qtdAntes, '->', qtdDepois);

if (embarques.length === 1 && qtdDepois === 0) {
  console.log('Smoke pedidos: TUDO OK');
} else {
  console.error('Smoke pedidos: FALHA');
  process.exit(1);
}
