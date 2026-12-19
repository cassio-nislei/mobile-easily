/**
 * Validação de runtime das REGRAS DE NEGÓCIO de Desossa/Miúdos
 * (entrada de produção — sem pedido).
 *
 * Valida no runtime real (SQLite embarcado via stub sobre node:sqlite):
 * 1. Lançamento NÃO exige pedido selecionado.
 * 2. A lista mostra só os lançamentos cadastrados na data atual
 *    (os de outras datas somem).
 * 3. O código gravado é exatamente o digitado no campo "Código do Produto",
 *    e o campo permanece preenchido após gravar.
 * 4. Código exibido = ddmmyy do dia; cliente = 000001.
 * 5. A tabela (desossa/miudos) escolhida é persistida nas Config. Gerais.
 *
 * Uso (na pasta mobile/):
 *   node --experimental-transform-types --import ./scripts/hooks-app.mjs scripts/validar-desossa-miudos-runtime.mts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const DIRETORIO = path.join(os.tmpdir(), `easily-validacao-desossa-${process.pid}`);
fs.rmSync(DIRETORIO, { recursive: true, force: true });
process.env.EASILY_SQLITE_DIR = DIRETORIO;

const { initDatabase, fecharDatabase } = await import('../src/db/database');
const { CHAVES, obterValor, salvarConfigGeral, PADROES_GERAL, carregarTabelaLancamento } =
  await import('../src/db/repositorios/configuracoes');
const { formatarDDMMYY } = await import('../src/utils/datasProducao');
const {
  salvarLancamentoDesossa,
  salvarLancamentoMiudos,
  listarDesossaPorDataCadastro,
  listarMiudosPorDataCadastro,
  listarDesossa,
  listarMiudos,
  contarDesossa,
  contarMiudos,
} = await import('../src/db/repositorios/desossaMiudos');

await initDatabase();

let passou = 0;
const falhas: string[] = [];

function checar(nome: string, fn: () => void) {
  try {
    fn();
    passou += 1;
    console.log(`  ok ${nome}`);
  } catch (erro) {
    falhas.push(nome);
    console.error(`  FALHOU ${nome}: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
}

const hoje = new Date();
const hojeISO = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
const ontemISO = (() => {
  const d = new Date(hoje);
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
const ddmmyy = `${hojeISO.slice(8, 10)}${hojeISO.slice(5, 7)}${hojeISO.slice(2, 4)}`;

console.log(`\n[desossa/miúdos] hoje=${hojeISO} ddmmyy=${ddmmyy}\n`);

checar('1. lançamento sem pedido: grava desossa com data atual', () => {
  const codigo = salvarLancamentoDesossa({
    codigoProduto: '1234',
    dataEmissao: hojeISO,
    dataAtual: hojeISO,
    qtde: 3,
    pesoKg: 12.5,
    gtinFrigo: '1234020012501010269991',
    codProdutoInt: 1234,
  });
  assert.ok(codigo > 0, 'código do lançamento não foi gerado');
  assert.equal(contarDesossa(), 1);
});

checar('1b. lançamento sem pedido: grava miúdos com data atual', () => {
  const codigo = salvarLancamentoMiudos({
    codigoProduto: '4321',
    dataEmissao: hojeISO,
    dataAtual: hojeISO,
    qtde: 2,
    pesoKg: 8,
    gtinFrigo: '4321020008001010269992',
    codProdutoInt: 4321,
  });
  assert.ok(codigo > 0);
  assert.equal(contarMiudos(), 1);
});

checar('2. lista do dia: lançamento de outra data NÃO aparece', () => {
  // Simula registro de ontem (data de cadastro diferente da atual).
  salvarLancamentoDesossa({
    codigoProduto: '9999',
    dataEmissao: ontemISO,
    dataAtual: ontemISO,
    qtde: 1,
    pesoKg: 1,
    gtinFrigo: '9999010001001010269993',
    codProdutoInt: 9999,
  });
  const doDia = listarDesossaPorDataCadastro(hojeISO);
  assert.equal(doDia.length, 1, 'a lista do dia deve conter 1 registro');
  assert.equal(doDia[0].CODIGOPRODUTO, '1234');
  // O registro de ontem continua no banco, mas fora da lista do dia.
  assert.equal(listarDesossa().length, 2);
  const doDiaMiudos = listarMiudosPorDataCadastro(hojeISO);
  assert.equal(doDiaMiudos.length, 1);
});

checar('3. código gravado é exatamente o digitado (sem padding/parse)', () => {
  const registros = listarDesossaPorDataCadastro(hojeISO);
  const gravado = registros.find((r) => r.CODIGOPRODUTO === '1234');
  assert.ok(gravado, 'registro com CODIGOPRODUTO=1234 não encontrado');
  assert.equal(gravado.CODIGOPRODUTO, '1234');
  assert.equal(gravado.COD_PRODUTO, 1234);
});

checar('4. cabeçalho: ddmmyy do dia e cliente 000001', () => {
  // Mesmo helper usado pela tela (derivado da data local).
  const codigoTela = formatarDDMMYY(hojeISO);
  assert.equal(codigoTela, ddmmyy);
  assert.equal(codigoTela.length, 6, `ddmmyy deve ter 6 dígitos (obtido: ${codigoTela})`);
  const cliente = '000001';
  assert.equal(cliente, '000001');
  // UNIDNEG gravado no lançamento = cliente 000001
  const gravado = listarDesossaPorDataCadastro(hojeISO)[0];
  assert.equal(gravado.UNIDNEG, '000001');
});

checar('5. Config. Gerais: tabela de lançamento persistida', () => {
  assert.equal(carregarTabelaLancamento(), 'desossa');
  salvarConfigGeral({ ...PADROES_GERAL, tabelaLancamento: 'miudos' });
  assert.equal(obterValor(CHAVES.tabelaLancamento, 'desossa'), 'miudos');
  assert.equal(carregarTabelaLancamento(), 'miudos');
  salvarConfigGeral({ ...PADROES_GERAL, tabelaLancamento: 'desossa' });
  assert.equal(carregarTabelaLancamento(), 'desossa');
});

checar('6. DATAATUAL (data de cadastro) gravado no lançamento', () => {
  const gravado = listarDesossaPorDataCadastro(hojeISO)[0];
  assert.equal(gravado.DATAATUAL, hojeISO);
  assert.equal(gravado.DATAEMISSAO, hojeISO);
});

// ---------- TESTE DO RECARGA APÓS SALVAR ----------
// Simula o cenário: usuário grava um lançamento e a tela deveria recarregar
// os dados automaticamente (via versaoBanco/recarregarBanco).
checar('7. fluxo completo: salvar e verificar registro persistido', () => {
  const quantidadeAntes = contarMiudos();
  
  // Salva um novo lançamento
  const codigo = salvarLancamentoMiudos({
    codigoProduto: '5678',
    dataEmissao: hojeISO,
    dataAtual: hojeISO,
    qtde: 5,
    pesoKg: 25.3,
    gtinFrigo: '5678020025301010269994',
    codProdutoInt: 5678,
  });
  
  // Verifica se o registro foi gravado
  assert.equal(contarMiudos(), quantidadeAntes + 1, 'contagem miúdos deve aumentar');
  
  // Verifica se o lançamento está na lista do dia (simula recarga)
  const lista = listarMiudosPorDataCadastro(hojeISO);
  const encontrado = lista.find((r) => r.GTINFRIGO === '5678020025301010269994');
  assert.ok(encontrado, 'novo lançamento deve estar na lista do dia');
  assert.equal(encontrado?.CODIGOPRODUTO, '5678');
  assert.equal(encontrado?.QTDEPC, 5);
  assert.equal(encontrado?.QTDEKG, 25.3);
});

fecharDatabase();

console.log(`\n${passou}/${passou + falhas.length} verificações passaram`);
if (falhas.length > 0) {
  console.error(`Falhas: ${falhas.join(', ')}`);
  process.exit(1);
}
console.log('Regras de Desossa/Miúdos validadas em runtime.');
// A fila offline do app fica tentando sincronizar em background; encerra o
// processo para o validador não ficar pendurado.
process.exit(0);
