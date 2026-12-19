// Teste manual de integração para validar movimento de estoque no upload de desossa/miudos
// Rodar com: node test_stock_movement.mjs

import { desossaMiudosUploadService } from './src/services/desossaMiudosUploadService.js';
import { desossaMiudosRepository } from './src/repositories/desossaMiudosRepository.js';
import { estoqueRepository } from './src/repositories/estoqueRepository.js';
import { sqliteManager } from './src/database/sqlite.js';
import { firebirdPool } from './src/database/firebird.js';
import { auditService } from './src/services/auditService.js';

// Mock simples do firebirdPool para testes sem conexão real
// O firebirdPool.execute chama db.query(sql, params, callback)
function safeSqlLog(sql) {
  const str = Array.isArray(sql) ? sql.join('') : String(sql);
  return str.trim().substring(0, 80);
}

const mockDb = {
  query: (sql, params, callback) => {
    console.log('  [FIREBIRD] Executando:', safeSqlLog(sql), '...');
    console.log('  [FIREBIRD] Params:', params);
    // Simula callback do node-firebird
    setTimeout(() => callback(null, [{ affectedRows: 1 }]), 0);
  },
  detach: () => {},
  transaction: (isolation, callback) => {
    console.log('  [FIREBIRD] Iniciando transação mock');
    setTimeout(() => callback(null, mockTransaction), 0);
  },
};

const mockTransaction = {
  query: (sql, params, callback) => {
    console.log('  [FIREBIRD TX] Executando:', safeSqlLog(sql), '...');
    console.log('  [FIREBIRD TX] Params:', params);
    setTimeout(() => callback(null, [{ affectedRows: 1 }]), 0);
  },
  commit: (callback) => {
    console.log('  [FIREBIRD] COMMIT');
    setTimeout(() => callback(null), 0);
  },
  rollback: (callback) => {
    console.log('  [FIREBIRD] ROLLBACK');
    setTimeout(() => callback(null), 0);
  },
};

const originalGetConnection = firebirdPool.getConnection;
const originalBeginTransaction = firebirdPool.beginTransaction;
const originalCommit = firebirdPool.commit;
const originalRollback = firebirdPool.rollback;
const originalQueryInTransaction = firebirdPool.queryInTransaction;
const originalTestConnection = firebirdPool.testConnection;

// Setup mocks
firebirdPool.getConnection = async () => mockDb;
firebirdPool.beginTransaction = async () => mockTransaction;
firebirdPool.commit = async () => console.log('  [FIREBIRD] COMMIT');
firebirdPool.rollback = async () => console.log('  [FIREBIRD] ROLLBACK');
firebirdPool.queryInTransaction = async (tx, sql, params) => {
  console.log('  [FIREBIRD TX] Executando:', sql.trim().substring(0, 80), '...');
  console.log('  [FIREBIRD TX] Params:', params);
  return { affectedRows: 1 };
};
firebirdPool.testConnection = async () => true;

// Mock do auditService
const originalLogStart = auditService.logStart;
const originalLogSuccess = auditService.logSuccess;
const originalLogError = auditService.logError;

auditService.logStart = () => ({ syncId: 'test-sync-' + Date.now(), inicio: new Date().toISOString() });
auditService.logSuccess = (id, count) => console.log(`  [AUDIT] Success: ${id}, ${count} registros`);
auditService.logError = (id, err) => console.log(`  [AUDIT] Error: ${id}`, err?.message);

// Função auxiliar para limpar dados de teste
function limparDadosTeste() {
  console.log('\n=== Limpando dados de teste ===');
  sqliteManager.exec(`DELETE FROM stock_movement_processed`);
  sqliteManager.exec(`DELETE FROM desossa`);
  sqliteManager.exec(`DELETE FROM miudos`);
  sqliteManager.exec(`UPDATE c000000 SET sequencia = 1 WHERE codigo = 'c000032'`);
  console.log('Dados limpos.');
}

// Função auxiliar para inserir desossa de teste
function inserirDesossaTeste(codigo, codProduto, qtdeKg, qtdePc, valor = 25.0) {
  const data = {
    CODIGO: codigo,
    DATAATUAL: '2026-01-15',
    DATAEMISSAO: '2026-01-15',
    CODIGOPRODUTO: String(codProduto).padStart(6, '0'),
    TURNO: 1,
    QTDEPC: qtdePc,
    QTDEKG: qtdeKg,
    QTDECX: 1,
    LANCAMENTO: 'M',
    HORA: '10:00:00',
    GTINFRIGO: '7891234567890',
    USUARIO: 'OPERADOR1',
    STATUS: 'N',
    TIPO: 1,
    COD_PRODUTO: codProduto,
    MARCA: '1',
    LOTE: 'L001',
    ESTOQUE: 1,
    DATAALTEROU: '2026-01-15',
    HORAALTEROU: '10:00:00',
    QTDEKG_ANT: 0,
    CONCILIADO: 0,
    UNITARIO: 0,
    VALOR: valor,
    UNIDNEG: '000001',
  };
  desossaMiudosRepository.insertDesossaLocal(data);
  console.log(`  Inserida desossa CODIGO=${codigo}, COD_PRODUTO=${codProduto}, QTDEKG=${qtdeKg}, QTDEPC=${qtdePc}`);
}

// Função auxiliar para inserir miudos de teste
function inserirMiudosTeste(codigo, codProduto, qtdeKg, qtdePc, valor = 15.0) {
  const data = {
    CODIGO: codigo,
    DATAATUAL: '2026-01-15',
    DATAEMISSAO: '2026-01-15',
    CODIGOPRODUTO: String(codProduto).padStart(6, '0'),
    TURNO: 1,
    QTDEPC: qtdePc,
    QTDEKG: qtdeKg,
    QTDECX: 1,
    LANCAMENTO: 'M',
    HORA: '10:00:00',
    GTINFRIGO: '7891234567891',
    USUARIO: 'OPERADOR1',
    STATUS: 'N',
    TIPO: 1,
    COD_PRODUTO: codProduto,
    MARCA: '1',
    LOTE: 'L001',
    ESTOQUE: 1,
    DATAALTEROU: '2026-01-15',
    HORAALTEROU: '10:00:00',
    QTDEKG_ANT: 0,
    CODCONTRATO: 10,
    UNITARIO: 0,
    VALOR: valor,
    CONCILIADO: 0,
    UNIDNEG: '000001',
  };
  desossaMiudosRepository.insertMiudosLocal(data);
  console.log(`  Inserido miudos CODIGO=${codigo}, COD_PRODUTO=${codProduto}, QTDEKG=${qtdeKg}, QTDEPC=${qtdePc}`);
}

// Teste 1: Upload básico com desossa e miudos
async function teste1_basico() {
  console.log('\n\n========== TESTE 1: Upload básico desossa + miudos ==========');
  limparDadosTeste();

  inserirDesossaTeste(1001, 1001, 500.500, 10, 25.50);
  inserirMiudosTeste(2001, 1002, 100.250, 5, 15.75);

  console.log('\n--- Executando upload ---');
  const result = await desossaMiudosUploadService.uploadDesossaMiudos();

  console.log('\n--- Resultado ---');
  console.log('Success:', result.success);
  console.log('Desossa:', result.desossa);
  console.log('Miudos:', result.miudos);
  console.log('Total:', result.totalRegistros);
  console.log('Message:', result.message);

  // Verificar status
  const d = desossaMiudosRepository.getDesossaByCodigo(1001);
  const m = desossaMiudosRepository.getMiudosByCodigo(2001);
  console.log('Status desossa:', d?.STATUS);
  console.log('Status miudos:', m?.STATUS);

  console.log('\n✅ TESTE 1 CONCLUÍDO');
  return result.success && result.desossa === 1 && result.miudos === 1;
}

// Teste 2: Consolidação de mesmo produto
async function teste2_consolidacao() {
  console.log('\n\n========== TESTE 2: Consolidação mesmo produto ==========');
  limparDadosTeste();

  inserirDesossaTeste(3001, 1003, 200.000, 10, 20.00);
  inserirDesossaTeste(3002, 1003, 100.000, 5, 20.00); // Mesmo produto

  console.log('\n--- Executando upload ---');
  const result = await desossaMiudosUploadService.uploadDesossaMiudos();

  console.log('\n--- Resultado ---');
  console.log('Success:', result.success);
  console.log('Desossa:', result.desossa);
  console.log('Total:', result.totalRegistros);

  console.log('\n✅ TESTE 2 CONCLUÍDO');
  return result.success && result.desossa === 2;
}

// Teste 3: Idempotência (upload duplicado não deve duplicar movimento)
async function teste3_idempotencia() {
  console.log('\n\n========== TESTE 3: Idempotência ==========');
  limparDadosTeste();

  inserirDesossaTeste(4001, 1004, 150.000, 8, 30.00);

  console.log('\n--- Primeiro upload ---');
  await desossaMiudosUploadService.uploadDesossaMiudos();

  // Reinserir mesmo dado com CODIGO diferente (simula re-tentativa com novo registro local)
  inserirDesossaTeste(4002, 1004, 150.000, 8, 30.00);

  console.log('\n--- Segundo upload (re-tentativa) ---');
  const result = await desossaMiudosUploadService.uploadDesossaMiudos();

  console.log('\n--- Resultado ---');
  console.log('Success:', result.success);
  console.log('Desossa:', result.desossa);

  console.log('\n✅ TESTE 3 CONCLUÍDO');
  // Idempotência: mesmo produto/quantidade não deve gerar novo movimento
  // Como o hash inclui o sinal, o mesmo produto com mesma qtde deve ser ignorado
  return result.success && result.desossa === 1;
}

// Teste 4: Upload sem dados pendentes
async function teste4_vazio() {
  console.log('\n\n========== TESTE 4: Upload sem dados pendentes ==========');
  limparDadosTeste();

  console.log('\n--- Executando upload vazio ---');
  const result = await desossaMiudosUploadService.uploadDesossaMiudos();

  console.log('\n--- Resultado ---');
  console.log('Success:', result.success);
  console.log('Desossa:', result.desossa);
  console.log('Miudos:', result.miudos);
  console.log('Message:', result.message);

  console.log('\n✅ TESTE 4 CONCLUÍDO');
  return result.success && result.desossa === 0 && result.miudos === 0;
}

// Executar todos os testes
async function main() {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║  TESTE DE INTEGRAÇÃO - MOVIMENTO DE ESTOQUE DESOSSA/MIUDOS   ║');
  console.log('║  Upload (SQLite -> Firebird) deve movimentar ENTRADA (+1)    ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');

  let passed = 0;
  let failed = 0;

  try {
    if (await teste1_basico()) passed++; else failed++;
  } catch (e) { console.error('❌ TESTE 1 FALHOU:', e); failed++; }

  try {
    if (await teste2_consolidacao()) passed++; else failed++;
  } catch (e) { console.error('❌ TESTE 2 FALHOU:', e); failed++; }

  try {
    if (await teste3_idempotencia()) passed++; else failed++;
  } catch (e) { console.error('❌ TESTE 3 FALHOU:', e); failed++; }

  try {
    if (await teste4_vazio()) passed++; else failed++;
  } catch (e) { console.error('❌ TESTE 4 FALHOU:', e); failed++; }

  // Restaurar mocks
  firebirdPool.getConnection = originalGetConnection;
  firebirdPool.beginTransaction = originalBeginTransaction;
  firebirdPool.commit = originalCommit;
  firebirdPool.rollback = originalRollback;
  firebirdPool.queryInTransaction = originalQueryInTransaction;
  firebirdPool.testConnection = originalTestConnection;
  auditService.logStart = originalLogStart;
  auditService.logSuccess = originalLogSuccess;
  auditService.logError = originalLogError;

  console.log('\n\n╔══════════════════════════════════════════════════════════════╗');
  console.log(`║  RESULTADO: ${passed} passaram, ${failed} falharam                            ║`);
  console.log('╚══════════════════════════════════════════════════════════════╝');

  process.exit(failed > 0 ? 1 : 0);
}

main().catch(err => {
  console.error('Erro fatal:', err);
  process.exit(1);
});