/**
 * Smoke test do sql.js em Node Ã¢â‚¬â€ valida o mesmo fluxo que o serviÃƒÂ§o
 * src/db/database.ts usa no navegador, executando a DDL REAL das tabelas
 * de negÃƒÂ³cio (src/db/sql/*.sql), idÃƒÂªntica ÃƒÂ  aplicada pelas migrations.
 *
 * Uso: npm run smoke:db
 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';

const require = createRequire(import.meta.url);
const aqui = dirname(fileURLToPath(import.meta.url));
const caminhoWasm = require.resolve('sql.js/dist/sql-wasm.wasm');

/** Executa um SELECT COUNT e retorna o total. */
const contagem = (database, sql, params = []) => {
  const stmt = database.prepare(sql);
  try {
    stmt.bind(params);
    stmt.step();
    return stmt.getAsObject().total;
  } finally {
    stmt.free();
  }
};

// 1. Inicializa o WASM (equivale a initSqlJs({ locateFile }) no serviÃƒÂ§o)
const SQL = await initSqlJs({ locateFile: () => caminhoWasm });
console.log('Ã¢Å“â€œ WASM do SQLite carregado');

// 2. Cria banco com a versÃƒÂ£o de schema atual das migrations
const db = new SQL.Database();
db.run('PRAGMA user_version = 12');
console.log('Ã¢Å“â€œ Banco criado (user_version = 12)');

// 3. DDL de clientes Ã¢â‚¬â€ exatamente a mesma que a migration v3 aplica no app
const ddlClientes = readFileSync(resolve(aqui, '../src/db/sql/c000007.sql'), 'utf8');
db.run(ddlClientes);
db.run('CREATE INDEX IF NOT EXISTS idx_c000007_nome ON C000007 (NOME)');
const colunasClientes = db.exec("SELECT COUNT(*) FROM pragma_table_info('C000007')")[0].values[0][0];
if (colunasClientes !== 107) throw new Error(`esperado 107 colunas em C000007, veio ${colunasClientes}`);
console.log(`Ã¢Å“â€œ C000007 criada com ${colunasClientes} colunas (DDL idÃƒÂªntica ÃƒÂ  migration v3)`);

// 6. Insert com parÃƒÂ¢metros + upsert ON CONFLICT (padrÃƒÂ£o do salvarCliente)
db.run(
  `INSERT INTO C000007 (CODIGO, NOME, APELIDO, CPF, CIDADE, UF, LIMITE)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ['000001', 'FAZENDA BOA VISTA', 'BOA VISTA', '123.456.789-00', 'LONDRINA', 'PR', 15000.0],
);
db.run(
  `INSERT INTO C000007 (CODIGO, NOME) VALUES (?, ?)
   ON CONFLICT(CODIGO) DO UPDATE SET NOME = excluded.NOME`,
  ['000001', 'FAZENDA BOA VISTA LTDA'],
);
const selCliente = db.prepare('SELECT NOME, LIMITE FROM C000007 WHERE CODIGO = ?');
selCliente.bind(['000001']);
selCliente.step();
const cliente = selCliente.getAsObject();
selCliente.free();
if (cliente.NOME !== 'FAZENDA BOA VISTA LTDA') throw new Error('upsert nÃƒÂ£o atualizou o NOME');
if (cliente.LIMITE !== 15000) throw new Error(`LIMITE inesperado: ${cliente.LIMITE}`);
db.run('INSERT INTO C000007 (CODIGO, NOME) VALUES (?, ?)', ['000002', 'FAZENDA SANTA MARIA']);
if (contagem(db, 'SELECT COUNT(*) AS total FROM C000007 WHERE NOME LIKE ?', ['%FAZENDA%']) !== 2) {
  throw new Error('busca por nome esperava 2');
}
console.log('Ã¢Å“â€œ C000007: insert + upsert (NOME atualizado, LIMITE preservado) + busca LIKE');

// 7. DDL de estoque Ã¢â‚¬â€ exatamente a mesma que a migration v4 aplica no app
const ddlEstoque = readFileSync(resolve(aqui, '../src/db/sql/c000100.sql'), 'utf8');
db.run(ddlEstoque);
db.run('CREATE INDEX IF NOT EXISTS idx_c000100_filial ON C000100 (CODFILIAL)');
const colunasEstoque = db.exec("SELECT COUNT(*) FROM pragma_table_info('C000100')")[0].values[0][0];
if (colunasEstoque !== 27) throw new Error(`esperado 27 colunas em C000100, veio ${colunasEstoque}`);
console.log(`Ã¢Å“â€œ C000100 criada com ${colunasEstoque} colunas (DDL idÃƒÂªntica ÃƒÂ  migration v4)`);

// 8. Insert com defaults do SQLite (current_date, current_time, etc.)
db.run(
  `INSERT INTO C000100 (CODPRODUTO, CODFILIAL, ESTOQUE_INICIAL, ENTRADAS, SAIDAS, ESTOQUE_ATUAL)
   VALUES (?, ?, ?, ?, ?, ?)`,
  ['000123', '000001', 100, 10, 5, 105],
);
const selEstoque = db.prepare(
  'SELECT DATAMOV, ULTIMAMOD, CODEMPRESA, PCINICIAL, UNIDNEG FROM C000100 WHERE CODPRODUTO = ?',
);
selEstoque.bind(['000123']);
selEstoque.step();
const saldo = selEstoque.getAsObject();
selEstoque.free();
if (!saldo.DATAMOV) throw new Error('DEFAULT current_date nÃƒÂ£o aplicou em DATAMOV');
if (!saldo.ULTIMAMOD) throw new Error('DEFAULT current_time nÃƒÂ£o aplicou em ULTIMAMOD');
if (saldo.CODEMPRESA !== 1) throw new Error(`CODEMPRESA esperava 1, veio ${saldo.CODEMPRESA}`);
if (saldo.PCINICIAL !== 0) throw new Error(`PCINICIAL esperava 0, veio ${saldo.PCINICIAL}`);
if (saldo.UNIDNEG !== '000001') throw new Error(`UNIDNEG esperava '000001', veio ${saldo.UNIDNEG}`);
console.log('Ã¢Å“â€œ C000100: defaults aplicados (DATAMOV, ULTIMAMOD, CODEMPRESA 1, PCINICIAL 0, UNIDNEG)');

// 9. Upsert pela chave composta (CODPRODUTO, CODFILIAL)
db.run(
  `INSERT INTO C000100 (CODPRODUTO, CODFILIAL, ENTRADAS) VALUES (?, ?, ?)
   ON CONFLICT(CODPRODUTO, CODFILIAL) DO UPDATE SET ENTRADAS = excluded.ENTRADAS`,
  ['000123', '000001', 12],
);
const selAtualizado = db.prepare(
  'SELECT ENTRADAS, ESTOQUE_ATUAL FROM C000100 WHERE CODPRODUTO = ? AND CODFILIAL = ?',
);
selAtualizado.bind(['000123', '000001']);
selAtualizado.step();
const atualizado = selAtualizado.getAsObject();
selAtualizado.free();
if (atualizado.ENTRADAS !== 12) throw new Error('upsert composto nÃƒÂ£o atualizou ENTRADAS');
if (atualizado.ESTOQUE_ATUAL !== 105) throw new Error(`ESTOQUE_ATUAL inesperado: ${atualizado.ESTOQUE_ATUAL}`);
db.run('INSERT INTO C000100 (CODPRODUTO, CODFILIAL, ESTOQUE_ATUAL) VALUES (?, ?, ?)', ['000123', '000002', 50]);
const saldosDoProduto = contagem(db, 'SELECT COUNT(*) AS total FROM C000100 WHERE CODPRODUTO = ?', ['000123']);
if (saldosDoProduto !== 2) throw new Error(`mesmo produto em 2 filiais esperava 2 saldos, veio ${saldosDoProduto}`);
if (contagem(db, 'SELECT COUNT(*) AS total FROM C000100 WHERE CODPRODUTO LIKE ?', ['%0123%']) !== 2) {
  throw new Error('busca LIKE em C000100 esperava 2');
}
console.log('Ã¢Å“â€œ C000100: upsert composto (ENTRADAS atualizado, ESTOQUE_ATUAL preservado), chave produto+filial');

// 10. DDL de produtos Ã¢â‚¬â€ exatamente a mesma que a migration v5 aplica no app
const ddlProdutos = readFileSync(resolve(aqui, '../src/db/sql/c000025.sql'), 'utf8');
db.run(ddlProdutos);
db.run('CREATE INDEX IF NOT EXISTS idx_c000025_produto ON C000025 (PRODUTO)');
db.run('CREATE INDEX IF NOT EXISTS idx_c000025_codbarra ON C000025 (CODBARRA)');
const colunasProdutos = db.exec("SELECT COUNT(*) FROM pragma_table_info('C000025')")[0].values[0][0];
if (colunasProdutos !== 231) throw new Error(`esperado 231 colunas em C000025, veio ${colunasProdutos}`);
console.log(`Ã¢Å“â€œ C000025 criada com ${colunasProdutos} colunas (DDL idÃƒÂªntica ÃƒÂ  migration v5)`);

// 11. Insert de produto com defaults do SQLite
db.run(
  `INSERT INTO C000025 (CODIGO, CODBARRA, PRODUTO, UNIDADE, PRECOVENDA, ESTOQUE, USA_BALANCA)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ['000001', '7891234567890', 'RACAO BOVINA 40KG', 'KG', 89.9, 120.5, 1],
);
const selProduto = db.prepare(
  `SELECT DATAMOV, CODEMPRESA, COMBO, CST_IPI, CODENQ_IPI, COD_PART,
          QTDECAIXAPROD, UNIDNEG, INFORMA_CODIGO_BARRA_XML
   FROM C000025 WHERE CODIGO = ?`,
);
selProduto.bind(['000001']);
selProduto.step();
const prod = selProduto.getAsObject();
selProduto.free();
if (!prod.DATAMOV) throw new Error('DEFAULT current_date nÃƒÂ£o aplicou em DATAMOV');
if (prod.CODEMPRESA !== 1) throw new Error(`CODEMPRESA esperava 1, veio ${prod.CODEMPRESA}`);
if (prod.COMBO !== 'N') throw new Error(`COMBO esperava 'N', veio ${prod.COMBO}`);
if (prod.CST_IPI !== '99') throw new Error(`CST_IPI esperava '99', veio ${prod.CST_IPI}`);
if (prod.CODENQ_IPI !== '000') throw new Error(`CODENQ_IPI esperava '000', veio ${prod.CODENQ_IPI}`);
if (prod.COD_PART !== '0') throw new Error(`COD_PART esperava '0', veio ${prod.COD_PART}`);
if (prod.QTDECAIXAPROD !== 1) throw new Error(`QTDECAIXAPROD esperava 1, veio ${prod.QTDECAIXAPROD}`);
if (prod.UNIDNEG !== '000001') throw new Error(`UNIDNEG esperava '000001', veio ${prod.UNIDNEG}`);
if (prod.INFORMA_CODIGO_BARRA_XML !== 'N') {
  throw new Error(`INFORMA_CODIGO_BARRA_XML esperava 'N', veio ${prod.INFORMA_CODIGO_BARRA_XML}`);
}
console.log('Ã¢Å“â€œ C000025: defaults aplicados (DATAMOV, CODEMPRESA 1, COMBO N, CST_IPI 99, COD_PART 0, UNIDNEG)');

// 13. Upsert + busca por cÃƒÂ³digo de barras + LIKE
db.run(
  `INSERT INTO C000025 (CODIGO, PRODUTO) VALUES (?, ?)
   ON CONFLICT(CODIGO) DO UPDATE SET PRODUTO = excluded.PRODUTO`,
  ['000001', 'RACAO BOVINA 40KG PREMIUM'],
);
const selProdutoBarra = db.prepare('SELECT PRODUTO, PRECOVENDA FROM C000025 WHERE CODBARRA = ?');
selProdutoBarra.bind(['7891234567890']);
selProdutoBarra.step();
const prodAtualizado = selProdutoBarra.getAsObject();
selProdutoBarra.free();
if (prodAtualizado.PRODUTO !== 'RACAO BOVINA 40KG PREMIUM') throw new Error('upsert nÃƒÂ£o atualizou o PRODUTO');
if (prodAtualizado.PRECOVENDA !== 89.9) throw new Error(`PRECOVENDA inesperado: ${prodAtualizado.PRECOVENDA}`);
db.run('INSERT INTO C000025 (CODIGO, PRODUTO) VALUES (?, ?)', ['000002', 'SAL MINERAL 25KG']);
if (contagem(db, 'SELECT COUNT(*) AS total FROM C000025 WHERE PRODUTO LIKE ?', ['%RACAO%']) !== 1) {
  throw new Error('busca por produto esperava 1');
}
console.log('Ã¢Å“â€œ C000025: upsert (PRODUTO atualizado, PRECOVENDA preservado), busca por cÃƒÂ³digo de barras e LIKE');

// 14. DDL de pedidos Ã¢â‚¬â€ exatamente a mesma que a migration v6 aplica no app
const ddlPedidos = readFileSync(resolve(aqui, '../src/db/sql/c000056.sql'), 'utf8');
const ddlItens = readFileSync(resolve(aqui, '../src/db/sql/c000057.sql'), 'utf8');
db.run(ddlPedidos);
db.run('CREATE INDEX IF NOT EXISTS idx_c000056_cliente ON C000056 (CODCLIENTE)');
db.run('CREATE INDEX IF NOT EXISTS idx_c000056_data ON C000056 (DATA)');
db.run(ddlItens);
const colunasPedido = db.exec("SELECT COUNT(*) FROM pragma_table_info('C000056')")[0].values[0][0];
if (colunasPedido !== 34) throw new Error(`esperado 34 colunas em C000056, veio ${colunasPedido}`);
const colunasItem = db.exec("SELECT COUNT(*) FROM pragma_table_info('C000057')")[0].values[0][0];
if (colunasItem !== 33) throw new Error(`esperado 33 colunas em C000057, veio ${colunasItem}`);
console.log(`Ã¢Å“â€œ C000056 criada com ${colunasPedido} colunas e C000057 com ${colunasItem} (DDL idÃƒÂªntica ÃƒÂ  migration v6)`);

// 15. Pedido + itens: insert com defaults e upserts
db.run(
  `INSERT INTO C000056 (CODIGO, DATA, CODCLIENTE, CODVENDEDOR, SUBTOTAL, TOTAL)
   VALUES (?, ?, ?, ?, ?, ?)`,
  ['000123', '2026-09-26T08:00:00', '000001', '000001', 375, 375],
);
const selPedido = db.prepare('SELECT AUTORIZADO, UNIDNEG FROM C000056 WHERE CODIGO = ?');
selPedido.bind(['000123']);
selPedido.step();
const ped = selPedido.getAsObject();
selPedido.free();
if (ped.AUTORIZADO !== '0') throw new Error(`AUTORIZADO esperava '0', veio ${ped.AUTORIZADO}`);
if (ped.UNIDNEG !== '000001') throw new Error(`UNIDNEG esperava '000001', veio ${ped.UNIDNEG}`);
db.run(
  `INSERT INTO C000056 (CODIGO, STATUS) VALUES (?, ?)
   ON CONFLICT(CODIGO) DO UPDATE SET STATUS = excluded.STATUS`,
  ['000123', 'F'],
);
const selPedidoStatus = db.prepare('SELECT STATUS, CODCLIENTE FROM C000056 WHERE CODIGO = ?');
selPedidoStatus.bind(['000123']);
selPedidoStatus.step();
const pedStatus = selPedidoStatus.getAsObject();
selPedidoStatus.free();
if (pedStatus.STATUS !== 'F') throw new Error('upsert do pedido nÃƒÂ£o atualizou o STATUS');
if (pedStatus.CODCLIENTE !== '000001') throw new Error('upsert do pedido perdeu o CODCLIENTE');

db.run(
  `INSERT INTO C000057 (CODIGO, ITEM, CODPRODUTO, PRODUTO, UNIDADE, QTDE, UNITARIO, TOTAL)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ['000123', '001', '000001', 'RACAO BOVINA 40KG', 'KG', 3, 90, 270],
);
db.run(
  `INSERT INTO C000057 (CODIGO, ITEM, CODPRODUTO, PRODUTO, UNIDADE, QTDE, UNITARIO, TOTAL)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ['000123', '002', '000002', 'SAL MINERAL 25KG', 'KG', 2, 52.5, 105],
);
db.run(
  `INSERT INTO C000057 (CODIGO, ITEM, QTDE, TOTAL) VALUES (?, ?, ?, ?)
   ON CONFLICT(CODIGO, ITEM) DO UPDATE SET QTDE = excluded.QTDE, TOTAL = excluded.TOTAL`,
  ['000123', '001', 4, 360],
);
const selItem = db.prepare('SELECT QTDE, TOTAL, UNITARIO FROM C000057 WHERE CODIGO = ? AND ITEM = ?');
selItem.bind(['000123', '001']);
selItem.step();
const itemAtualizado = selItem.getAsObject();
selItem.free();
if (itemAtualizado.QTDE !== 4) throw new Error('upsert composto do item nÃƒÂ£o atualizou QTDE');
if (itemAtualizado.TOTAL !== 360) throw new Error(`TOTAL do item inesperado: ${itemAtualizado.TOTAL}`);
if (itemAtualizado.UNITARIO !== 90) throw new Error(`UNITARIO nÃƒÂ£o preservado: ${itemAtualizado.UNITARIO}`);
const somaItens = contagem(db, 'SELECT SUM(TOTAL) AS total FROM C000057 WHERE CODIGO = ?', ['000123']);
if (somaItens !== 465) throw new Error(`soma dos itens esperava 465, veio ${somaItens}`);
console.log('Ã¢Å“â€œ C000056/C000057: pedido com defaults (AUTORIZADO 0), upserts e itens somando 465');

// 16. DDL de expediÃƒÂ§ÃƒÂ£o Ã¢â‚¬â€ exatamente a mesma que a migration v7 aplica no app
const ddlEmbarque = readFileSync(resolve(aqui, '../src/db/sql/embarque.sql'), 'utf8');
db.run(ddlEmbarque);
db.run('CREATE INDEX IF NOT EXISTS idx_embarque_data ON EMBARQUE (DATAEMISSAO)');
db.run('CREATE INDEX IF NOT EXISTS idx_embarque_pedido ON EMBARQUE (CODPEDIDO)');
db.run('CREATE INDEX IF NOT EXISTS idx_embarque_cliente ON EMBARQUE (CODIGOCLIENTE)');
db.run('CREATE INDEX IF NOT EXISTS idx_embarque_romaneio ON EMBARQUE (ROMANEIO)');
const colunasEmbarque = db.exec("SELECT COUNT(*) FROM pragma_table_info('EMBARQUE')")[0].values[0][0];
if (colunasEmbarque !== 27) throw new Error(`esperado 27 colunas em EMBARQUE, veio ${colunasEmbarque}`);
console.log(`Ã¢Å“â€œ EMBARQUE criada com ${colunasEmbarque} colunas (DDL idÃƒÂªntica ÃƒÂ  migration v7)`);

// 17. ExpediÃƒÂ§ÃƒÂ£o: cÃƒÂ³digo auto-atribuÃƒÂ­do (INTEGER PRIMARY KEY), defaults, upsert e soma de kg
db.run(
  `INSERT INTO EMBARQUE (ROMANEIO, PLACA, DATAEMISSAO, CODIGOCLIENTE, QTDEPC, QTDEKG)
   VALUES (?, ?, ?, ?, ?, ?)`,
  ['ROM-0001', 'ABC1D23', '2026-09-26', '000001', 4, 1310.25],
);
const selEmb = db.prepare('SELECT CODIGO, FLAG, UNIDNEG FROM EMBARQUE WHERE ROMANEIO = ?');
selEmb.bind(['ROM-0001']);
selEmb.step();
const emb = selEmb.getAsObject();
selEmb.free();
if (emb.CODIGO !== 1) throw new Error(`CODIGO auto-atribuÃƒÂ­do esperava 1, veio ${emb.CODIGO}`);
if (emb.FLAG !== 0) throw new Error(`FLAG esperava 0, veio ${emb.FLAG}`);
if (emb.UNIDNEG !== '000001') throw new Error(`UNIDNEG esperava '000001', veio ${emb.UNIDNEG}`);
db.run(
  'INSERT INTO EMBARQUE (ROMANEIO, DATAEMISSAO, QTDEPC, QTDEKG) VALUES (?, ?, ?, ?)',
  ['ROM-0002', '2026-09-26', 4, 1180],
);
db.run(
  `INSERT INTO EMBARQUE (CODIGO, QTDEKG) VALUES (?, ?)
   ON CONFLICT(CODIGO) DO UPDATE SET QTDEKG = excluded.QTDEKG`,
  [1, 1310.5],
);
const selEmbUp = db.prepare('SELECT QTDEKG, PLACA, ROMANEIO FROM EMBARQUE WHERE CODIGO = ?');
selEmbUp.bind([1]);
selEmbUp.step();
const embUp = selEmbUp.getAsObject();
selEmbUp.free();
if (embUp.QTDEKG !== 1310.5) throw new Error(`QTDEKG esperava 1310.5, veio ${embUp.QTDEKG}`);
if (embUp.PLACA !== 'ABC1D23') throw new Error(`PLACA nÃƒÂ£o preservada no upsert: ${embUp.PLACA}`);
const somaKgData = contagem(db, 'SELECT SUM(QTDEKG) AS total FROM EMBARQUE WHERE DATAEMISSAO = ?', ['2026-09-26']);
if (somaKgData !== 2490.5) throw new Error(`soma de kg do dia esperava 2490.5, veio ${somaKgData}`);
const kgRomaneio = contagem(db, 'SELECT SUM(QTDEKG) AS total FROM EMBARQUE WHERE ROMANEIO = ?', ['ROM-0001']);
if (kgRomaneio !== 1310.5) throw new Error(`kg do romaneio esperava 1310.5, veio ${kgRomaneio}`);
console.log('Ã¢Å“â€œ EMBARQUE: cÃƒÂ³digo auto-atribuÃƒÂ­do, defaults, upsert e soma de kg por data/romaneio');

// 18. DDL de expediÃƒÂ§ÃƒÂ£o de miÃƒÂºdos Ã¢â‚¬â€ exatamente a mesma que a migration v8 aplica no app
const ddlEmbarqueCx = readFileSync(resolve(aqui, '../src/db/sql/embarquecx.sql'), 'utf8');
db.run(ddlEmbarqueCx);
db.run('CREATE INDEX IF NOT EXISTS idx_embarquecx_data ON EMBARQUECX (DATAEMISSAO)');
db.run('CREATE INDEX IF NOT EXISTS idx_embarquecx_pedido ON EMBARQUECX (CODPEDIDO)');
db.run('CREATE INDEX IF NOT EXISTS idx_embarquecx_cliente ON EMBARQUECX (CODIGOCLIENTE)');
db.run('CREATE INDEX IF NOT EXISTS idx_embarquecx_romaneio ON EMBARQUECX (ROMANEIO)');
const colunasEmbarqueCx = db.exec("SELECT COUNT(*) FROM pragma_table_info('EMBARQUECX')")[0].values[0][0];
if (colunasEmbarqueCx !== 27) throw new Error(`esperado 27 colunas em EMBARQUECX, veio ${colunasEmbarqueCx}`);
console.log(`Ã¢Å“â€œ EMBARQUECX criada com ${colunasEmbarqueCx} colunas (DDL idÃƒÂªntica ÃƒÂ  migration v8)`);

// 19. MiÃƒÂºdos: numeraÃƒÂ§ÃƒÂ£o prÃƒÂ³pria (independente da EMBARQUE), defaults e soma de kg
db.run(
  `INSERT INTO EMBARQUECX (ROMANEIO, PLACA, DATAEMISSAO, CODIGOCLIENTE, QTDECX, QTDEKG)
   VALUES (?, ?, ?, ?, ?, ?)`,
  ['ROM-0009', 'XYZ9W87', '2026-09-26', '000002', 12, 310.5],
);
const selCx = db.prepare('SELECT CODIGO, FLAG, UNIDNEG FROM EMBARQUECX WHERE ROMANEIO = ?');
selCx.bind(['ROM-0009']);
selCx.step();
const cx = selCx.getAsObject();
selCx.free();
if (cx.CODIGO !== 1) throw new Error(`CODIGO auto-atribuÃƒÂ­do em EMBARQUECX esperava 1, veio ${cx.CODIGO}`);
if (cx.FLAG !== 0) throw new Error(`FLAG esperava 0, veio ${cx.FLAG}`);
if (cx.UNIDNEG !== '000001') throw new Error(`UNIDNEG esperava '000001', veio ${cx.UNIDNEG}`);
db.run(
  'INSERT INTO EMBARQUECX (ROMANEIO, DATAEMISSAO, QTDECX, QTDEKG) VALUES (?, ?, ?, ?)',
  ['ROM-0010', '2026-09-26', 8, 244.5],
);
const kgCxRomaneio = contagem(db, 'SELECT SUM(QTDEKG) AS total FROM EMBARQUECX WHERE ROMANEIO = ?', ['ROM-0009']);
if (kgCxRomaneio !== 310.5) throw new Error(`kg do romaneio de miÃƒÂºdos esperava 310.5, veio ${kgCxRomaneio}`);
const kgCxDia = contagem(db, 'SELECT SUM(QTDEKG) AS total FROM EMBARQUECX WHERE DATAEMISSAO = ?', ['2026-09-26']);
if (kgCxDia !== 555) throw new Error(`kg de miÃƒÂºdos do dia esperava 555, veio ${kgCxDia}`);
const kgTotalCx = contagem(db, 'SELECT SUM(QTDEKG) AS total FROM EMBARQUECX');
if (kgTotalCx !== 555) throw new Error(`kg totais de miÃƒÂºdos esperava 555, veio ${kgTotalCx}`);
console.log('Ã¢Å“â€œ EMBARQUECX: numeraÃƒÂ§ÃƒÂ£o prÃƒÂ³pria (CODIGO 1), defaults, soma de kg por romaneio/dia/total');

// 20. Exporta os bytes e reabre (equivale ÃƒÂ  persistÃƒÂªncia no IndexedDB)
const bytes = db.export();
if (!(bytes instanceof Uint8Array) || bytes.length < 1024) {
  throw new Error('export() nÃƒÂ£o retornou um banco vÃƒÂ¡lido');
}
const db2 = new SQL.Database(bytes);
if (contagem(db2, 'SELECT COUNT(*) AS total FROM C000007') !== 2) throw new Error('banco reaberto perdeu clientes');
if (contagem(db2, 'SELECT COUNT(*) AS total FROM C000100') !== 2) throw new Error('banco reaberto perdeu saldos');
if (contagem(db2, 'SELECT COUNT(*) AS total FROM C000025') !== 2) throw new Error('banco reaberto perdeu produtos');
if (contagem(db2, 'SELECT COUNT(*) AS total FROM C000056') !== 1) throw new Error('banco reaberto perdeu pedidos');
if (contagem(db2, 'SELECT COUNT(*) AS total FROM C000057') !== 2) throw new Error('banco reaberto perdeu itens de pedido');
if (contagem(db2, 'SELECT COUNT(*) AS total FROM EMBARQUE') !== 2) throw new Error('banco reaberto perdeu embarques');
if (contagem(db2, 'SELECT COUNT(*) AS total FROM EMBARQUECX') !== 2) throw new Error('banco reaberto perdeu expediÃƒÂ§ÃƒÂµes de miÃƒÂºdos');
const versaoReaberta = db2.exec('PRAGMA user_version')[0].values[0][0];
if (versaoReaberta !== 12) throw new Error(`user_version nÃƒÂ£o persistiu (${versaoReaberta})`);
console.log(`Ã¢Å“â€œ Export/reimport: banco de ${bytes.length} bytes reaberto com clientes, saldos, produtos, pedido com 2 itens, 2 embarques, 2 expediÃƒÂ§ÃƒÂµes de miÃƒÂºdos e user_version intacto`);

console.log('\nSmoke test do sql.js: TUDO OK');
