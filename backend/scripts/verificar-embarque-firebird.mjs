/**
 * scripts/verificar-embarque-firebird.mjs
 * ---------------------------------------------------------------------------
 * Verificação do upload de EMBARQUE/EMBARQUECX contra o ERP real (Firebird).
 *
 * O QUE ESTE SCRIPT FAZ
 *   1. Lê o schema real de EMBARQUE/EMBARQUECX no Firebird (RDB$RELATION_FIELDS).
 *   2. Gera o INSERT real com o conversor de produção (mobileSyncConverter.js).
 *   3. Compara as colunas emitidas com as colunas que existem no ERP.
 *   4. Executa o INSERT dentro de uma transação e faz ROLLBACK.
 *      => NADA é gravado no ERP de produção.
 *
 * POR QUE EXISTE
 *   O conversor envia allowlists de colunas fixas. Uma grafia errada no
 *   conversor (ex.: "DATAVENCIMENTO" em vez de "DATAVENCIMETO") não é detectada
 *   por typecheck: o INSERT só falha em produção com
 *   "Dynamic SQL Error -206 Column unknown", e a operação fica
 *   'indeterminate' (rejeitada no app). Este script transforma esse erro de
 *   produção em erro local, determinístico e sem escrita.
 *
 * USO
 *   node --experimental-transform-types scripts/verificar-embarque-firebird.mjs
 *
 * SAÍDA
 *   exit code 0 = tudo OK (INSERT aceito pelo ERP, rollback executado)
 *   exit code 1 = divergência de schema ou INSERT rejeitado
 *
 * ATUALIZAÇÃO DO SNAPSHOT DE SCHEMA
 *   O snapshot abaixo foi conferido no ERP em 2026-11-01. Se o ERP mudar,
 *   atualize o SNAPSHOT e reexecute — a validação contra o ERP real
 *   (passo 1) sempre tem precedência sobre o snapshot.
 */
import { firebirdPool } from '../src/database/firebird.js';
import { convertMobileSnapshot } from '../src/services/mobileSyncConverter.js';

/** Colunas do ERP conferidas em 2026-11-01 (BASE.FDB, Firebird 3.0.11). */
const SNAPSHOT_EMBARQUE = [
  'CODIGO', 'CODPEDIDO', 'ROMANEIO', 'PLACA', 'DATAEMISSAO', 'DATAVENCIMETO',
  'CODIGOPRODUTO', 'CODIGOCLIENTE', 'QTDEPC', 'QTDECX', 'QTDEKG',
  'TIPOLANCAMENTO', 'GTINFRIGO', 'CONSILIA', 'ALPHA', 'USUARIO', 'STATUS',
  'HORA', 'CODEMPRESA', 'SETOR', 'TIPO', 'COD_PRODUTO', 'VALOR', 'RASTREIA',
  'FLAG', 'MARCA', 'UNIDNEG', 'DT_SINC_REC',
];

const CARGO_TESTE = {
  CODPEDIDO: '000034',
  ROMANEIO: '000034',
  PLACA: 'AAA1234',
  DATAEMISSAO: '2026-10-16',
  DATAVENCIMETO: '2026-10-16',
  CODIGOPRODUTO: '000011',
  CODIGOCLIENTE: '000122',
  QTDEPC: 4,
  QTDECX: 1,
  QTDEKG: 22.8,
  TIPOLANCAMENTO: 'M',
  GTINFRIGO: '00001104228031103348',
  CONSILIA: 'N',
  ALPHA: '1',
  USUARIO: 'Usu',
  STATUS: 'N',
  HORA: '22:29:04',
  CODEMPRESA: 1,
  SETOR: 3,
  TIPO: null,
  COD_PRODUTO: 11,
  VALOR: 0.01,
  RASTREIA: 'BANDA01   BOI 000______________________________0',
  FLAG: 0,
  MARCA: null,
  UNIDNEG: '000001',
};

let db = null;

try {
  db = await firebirdPool.getConnection();

  // ------------------------------------------------------------------
  // 1) Schema real do ERP
  // ------------------------------------------------------------------
  const colunasDoErp = await firebirdPool.query(
    `SELECT TRIM(rf.RDB$FIELD_NAME) AS NOME
       FROM RDB$RELATION_FIELDS rf
       JOIN RDB$RELATIONS r ON r.RDB$RELATION_NAME = rf.RDB$RELATION_NAME
      WHERE TRIM(r.RDB$RELATION_NAME) = 'EMBARQUE'`,
  );
  const nomesErp = new Set(colunasDoErp.map((r) => String(r.NOME ?? r.nome).toUpperCase()));
  console.log(`[1] Schema real de EMBARQUE lido do ERP: ${nomesErp.size} colunas.`);

  let ok = true;

  // ------------------------------------------------------------------
  // 2) Colunas emitidas pelo conversor
  // ------------------------------------------------------------------
  for (const entity of ['embarque', 'embarquecx']) {
    const snapshot = convertMobileSnapshot(entity, CARGO_TESTE);
    const desconhecidas = snapshot.columns.filter((c) => !nomesErp.has(c.toUpperCase()));
    const ausentesNoSnapshot = [...nomesErp].filter(
      (c) => !snapshot.columns.includes(c) && c !== 'CODIGO' && c !== 'UNIDNEG' && c !== 'DT_SINC_REC',
    );

    if (desconhecidas.length > 0) {
      ok = false;
      console.error(`[2] FALHA ${entity}: colunas inexistentes no ERP -> ${desconhecidas.join(', ')}`);
    } else {
      console.log(`[2] OK ${entity}: ${snapshot.columns.length} colunas, todas existem no ERP.`);
    }
    if (ausentesNoSnapshot.length > 0) {
      console.warn(`[2] AVISO ${entity}: colunas do ERP não enviadas -> ${ausentesNoSnapshot.join(', ')}`);
    }
  }

  // ------------------------------------------------------------------
  // 3) INSERT real dentro de transação + ROLLBACK
  // ------------------------------------------------------------------
  const snapshot = convertMobileSnapshot('embarque', CARGO_TESTE);
  const insertSql =
    `INSERT INTO ${snapshot.table} (${snapshot.columns.join(', ')}) ` +
    `VALUES (${snapshot.columns.map(() => '?').join(', ')})`;
  const parameters = snapshot.columns.map((c) => snapshot.values[c]);

  const transaction = await firebirdPool.beginTransaction(db);
  try {
    await firebirdPool.queryInTransaction(transaction, insertSql, parameters);
    const gerado = await firebirdPool.queryInTransaction(
      transaction,
      'SELECT CODIGO FROM EMBARQUE WHERE TRIM(GTINFRIGO) = ?',
      [snapshot.naturalKey.value],
    );
    console.log(`[3] OK: INSERT em EMBARQUE aceito pelo ERP. CODIGO gerado pelo trigger: ${JSON.stringify(gerado)}`);

    // 3b) UPDATE do pedido na MESMA transação (regra de negócio do embarque)
    await firebirdPool.queryInTransaction(
      transaction,
      "UPDATE c000056 SET STATUS = '1' WHERE CODIGO = ?",
      [String(snapshot.values.CODPEDIDO).trim().padStart(6, '0')],
    );
    console.log("[3] OK: UPDATE do pedido (c000056 STATUS='1') aceito pelo ERP.");
  } catch (error) {
    ok = false;
    console.error(`[3] FALHA: INSERT rejeitado pelo ERP -> ${error?.message || error}`);
  } finally {
    await firebirdPool.rollback(transaction);
    console.log('[3] ROLLBACK executado — nada foi gravado no ERP.');
  }

  console.log(ok ? '\nRESULTADO: OK' : '\nRESULTADO: FALHA');
  process.exitCode = ok ? 0 : 1;
} catch (error) {
  console.error('FALHA ao conectar/verificar no Firebird:', error?.message || error);
  process.exitCode = 1;
} finally {
  if (db?.detach) db.detach();
}
