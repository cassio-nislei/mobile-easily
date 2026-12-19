/**
 * Conferência de paridade do port web → mobile (verificação final, FASE 5).
 *
 * O portar-web.cjs é one-shot; este script é o contrato PERMANENTE dele:
 * revalida, a qualquer momento, que o que ele copiou/gerou continua idêntico
 * à fonte. Se alguém editar um lado sem o outro, aqui aparece.
 *
 * Três grupos, byte a byte:
 * 1. VERBATIM (lista exportada do portar-web.cjs): frontend/src/X === mobile/src/X.
 * 2. db/sql: cada frontend/src/db/sql/*.sql, regenerado com o MESMO
 *    gerador do portar-web, deve ser igual ao mobile/src/db/sql/*.ts —
 *    além de não sobrar/faltar .ts no mobile.
 * 3. assets/icones: cada .svg do web === .svg do mobile.
 *
 * Uso (a partir de mobile/):  node scripts/conferir-paridade.cjs
 * Saída: uma linha por arquivo + resumo; exit 1 se qualquer par divergir.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { VERBATIM, gerarTsDeSql } = require('./portar-web.cjs');

const RAIZ = path.resolve(__dirname, '..');
const WEB = path.resolve(RAIZ, '..', 'frontend', 'src');
const MOBILE = path.resolve(RAIZ, 'src');
const WEB_ASSETS = path.resolve(RAIZ, '..', 'frontend', 'assets', 'icones');
const MOBILE_ASSETS = path.resolve(RAIZ, 'assets', 'icones');

let ok = 0;
const falhas = [];

function conferir(descricao, condicao, detalhe) {
  if (condicao) {
    ok++;
    console.log(`  ok  ${descricao}`);
  } else {
    falhas.push(descricao);
    console.error(`DIVERGE ${descricao}${detalhe ? ` — ${detalhe}` : ''}`);
  }
}

function bytesIguais(arquivoA, arquivoB) {
  const a = fs.readFileSync(arquivoA);
  const b = fs.readFileSync(arquivoB);
  return Buffer.compare(a, b) === 0;
}

// ---------- 1. Arquivos verbatim (byte a byte) ----------

console.log('Verbatim (frontend/src === mobile/src):\n');
for (const relativo of VERBATIM) {
  const web = path.join(WEB, relativo);
  const mobile = path.join(MOBILE, relativo);
  for (const arquivo of [web, mobile]) {
    if (!fs.existsSync(arquivo)) {
      falhas.push(relativo);
      console.error(`FALTA  ${relativo} — ${arquivo} não existe`);
    }
  }
  if (fs.existsSync(web) && fs.existsSync(mobile)) {
    conferir(relativo, bytesIguais(web, mobile));
  }
}

// ---------- 2. .sql → .ts (mesmo gerador do portar-web) ----------

console.log('\nSQL convertido (regenerado === mobile/src/db/sql/*.ts):\n');
const pastaSql = path.join(WEB, 'db', 'sql');
const sqls = fs.readdirSync(pastaSql).filter((f) => f.endsWith('.sql')).sort();
for (const sql of sqls) {
  const esperado = gerarTsDeSql(sql, fs.readFileSync(path.join(pastaSql, sql), 'utf8'));
  const destino = path.join(MOBILE, 'db', 'sql', sql.replace(/\.sql$/, '.ts'));
  if (!fs.existsSync(destino)) {
    falhas.push(`db/sql/${sql}`);
    console.error(`FALTA  db/sql/${sql} — ${destino} não existe`);
    continue;
  }
  conferir(
    `db/sql/${sql}`,
    fs.readFileSync(destino, 'utf8') === esperado,
    'conteúdo difere do gerado a partir do .sql atual',
  );
}

// Nenhum .ts órfão no mobile (fonte apagada/renomeada no web sem re-portar).
const tsMobile = fs
  .readdirSync(path.join(MOBILE, 'db', 'sql'))
  .filter((f) => f.endsWith('.ts'))
  .sort();
const esperadosTs = sqls.map((f) => f.replace(/\.sql$/, '.ts'));
if (JSON.stringify(tsMobile) !== JSON.stringify(esperadosTs)) {
  falhas.push('db/sql: conjunto de arquivos');
  console.error(`DIVERGE db/sql: mobile tem [${tsMobile}] mas o web gera [${esperadosTs}]`);
} else {
  ok++;
  console.log('  ok  db/sql: nenhum .ts órfão no mobile');
}

// ---------- 3. SVGs dos ícones (byte a byte) ----------

console.log('\nSVGs (frontend/assets/icones === mobile/assets/icones):\n');
const svgs = fs.readdirSync(WEB_ASSETS).filter((f) => f.endsWith('.svg')).sort();
for (const svg of svgs) {
  const destino = path.join(MOBILE_ASSETS, svg);
  if (!fs.existsSync(destino)) {
    falhas.push(`assets/icones/${svg}`);
    console.error(`FALTA  assets/icones/${svg} — ${destino} não existe`);
    continue;
  }
  conferir(`assets/icones/${svg}`, bytesIguais(path.join(WEB_ASSETS, svg), destino));
}

// ---------- Resumo ----------

const total = ok + falhas.length;
console.log(`\n${ok}/${total} pares conferidos`);
if (falhas.length > 0) {
  console.error('\nDIVERGÊNCIAS:');
  for (const nome of falhas) console.error(`  - ${nome}`);
  console.error('\nReexecute node scripts/portar-web.cjs para re-sincronizar (ou ajuste os dois lados à mão).');
  process.exitCode = 1;
} else {
  console.log('Paridade web → mobile OK: verbatim, SQL convertido e ícones idênticos à fonte.');
}
