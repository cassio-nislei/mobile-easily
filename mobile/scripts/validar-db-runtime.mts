/**
 * Validação de runtime do banco embarcado (expo-sqlite) no mobile.
 *
 * Roda o código REAL do app — database.ts, migrations, os 12 SQL de DDL/seed
 * e todos os repositórios — dentro do Node, com a fronteira nativa do
 * expo-sqlite substituída pelo stub fiel sobre node:sqlite
 * (scripts/stubs/expo-sqlite.cjs). A superfície do expo-sqlite é a mesma
 * documentada (openDatabaseSync/execSync/runSync/getAllSync/getFirstSync),
 * então o que passa aqui tem a mesma semântica de falha no dispositivo.
 *
 * Uso (na pasta mobile/):
 *   node --experimental-transform-types --import ./scripts/hooks-sqlite.mjs scripts/validar-db-runtime.mts
 * (ou `npm run validar:db`)
 *
 * O banco de cada execução vive num diretório temporário novo: a validação
 * começa sempre do zero — v1 a v14 de migrations + seeds — e o diretório é
 * removido no fim.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// Import de tipo é sintaxe eliminável — o strip do Node o remove; existe só
// pro cast consciente do teste de atomicidade abaixo.
import type { ItemPedido } from '../src/db/repositorios/pedidos';

// Diretório fresco por execução, removido no fim (antes de importar o stub,
// que lê a variável no require). Assim as migrations rodam a cada validação.
const DIRETORIO = path.join(os.tmpdir(), `easily-validacao-db-${process.pid}`);
fs.rmSync(DIRETORIO, { recursive: true, force: true });
process.env.EASILY_SQLITE_DIR = DIRETORIO;

// Imports dinâmicos: só depois da env var acima. Os hooks redirecionam
// 'expo-sqlite' para o stub e resolvem os imports relativos sem extensão.
const { initDatabase, fecharDatabase, resetDatabase, run, getAll, getOne, emTransacao, salvarUpsert } =
  await import('../src/db/database');
const { CHAVES, obterValor, carregarConfigGeral, salvarConfigGeral, carregarConfigServidor, PADROES_GERAL, PADROES_SERVIDOR } =
  await import('../src/db/repositorios/configuracoes');
const { contarClientes, buscarClientePorCodigo, buscarClientes, excluirCliente } =
  await import('../src/db/repositorios/clientes');
const { contarProdutos, buscarProdutoPorCodigo, buscarProdutoPorCodigoBarra, buscarProdutos } =
  await import('../src/db/repositorios/produtos');
const { contarEstoque, buscarEstoquePorProduto, listarEstoquePorFilial } =
  await import('../src/db/repositorios/estoque');
const {
  contarPedidos,
  buscarPedidoPorCodigo,
  salvarPedidoComItens,
  listarItensDoPedido,
  contarItens,
  excluirPedido,
  excluirItemPedido,
} = await import('../src/db/repositorios/pedidos');
const { listarPedidosView, buscarPedacoView, buscarFiltroPesagem } =
  await import('../src/db/repositorios/pedidosView');
const {
  contarEmbarques,
  novoCodigoEmbarque,
  salvarEmbarque,
  buscarEmbarquePorCodigo,
  salvarPesagemEmbarque,
  somarKgEmbarques,
  listarEmbarquesPorData,
  buscarEmbarques,
  excluirEmbarque,
  excluirEmbarquePorGtin,
} = await import('../src/db/repositorios/embarques');
const { contarEmbarquesCx, salvarEmbarqueCx, novoCodigoEmbarqueCx } =
  await import('../src/db/repositorios/embarquescx');
const { contarOutboxNaoAceito, listarOutbox } =
  await import('../src/db/repositorios/syncOutbox');

// ---------- Mini-harness ----------

const falhas: string[] = [];
let ok = 0;

function checar(nome: string, fn: () => void): void {
  try {
    fn();
    ok++;
    console.log(`  ok  ${nome}`);
  } catch (erro) {
    falhas.push(nome);
    console.error(`FALHOU  ${nome}`);
    console.error(erro instanceof Error ? `        ${erro.message}` : `        ${erro}`);
  }
}

/** Data ISO de hoje (YYYY-MM-DD) — o seed do pedido e o app_meta usam 'now'. */
const hoje = () => new Date().toISOString().slice(0, 10);

console.log(`Validação de runtime do banco (dir: ${DIRETORIO})\n`);

// ---------- 1. Gate antes da inicialização ----------

checar('run() antes de initDatabase() lança o erro do gate', () => {
  assert.throws(() => run('SELECT 1'), /não inicializado/i);
});

// ---------- 2. Inicialização (idempotente, concorrência do StrictMode) ----------

const [db1, db2, db3] = await Promise.all([initDatabase(), initDatabase(), initDatabase()]);
checar('initDatabase() concorrente devolve a mesma instância (StrictMode)', () => {
  assert.equal(db1, db2);
  assert.equal(db2, db3);
});

// ---------- 3. Migrations (v1 a v14) ----------

checar('PRAGMA user_version = 15 (todas as migrations aplicadas)', () => {
  assert.equal(getOne<{ user_version: number }>('PRAGMA user_version')?.user_version, 15);
});

checar('app_meta.criado_em gravado com a data de hoje', () => {
  const linha = getOne<{ valor: string }>(`SELECT valor FROM app_meta WHERE chave = 'criado_em'`);
  assert.ok(linha?.valor, 'app_meta.criado_em ausente');
  assert.ok(linha!.valor.startsWith(hoje()), `esperava data ${hoje()}, veio ${linha!.valor}`);
});

// ---------- 4. Seeds do ERP (migrations v9 a v12) ----------

checar('C000007: 1 cliente semeado — Frisago 000001', () => {
  assert.equal(contarClientes(), 1);
  const cliente = buscarClientePorCodigo('000001');
  assert.equal(cliente?.CODIGO, '000001');
  assert.ok(cliente?.APELIDO || cliente?.NOME, 'cliente sem APELIDO/NOME');
});

checar('C000025: 14 produtos de miúdos semeados (UNIDADE KG, USA_BALANCA 2)', () => {
  assert.equal(contarProdutos(), 14);
  const primeiro = buscarProdutoPorCodigo('000010');
  assert.ok(primeiro, 'produto 000010 ausente');
  assert.equal(primeiro?.UNIDADE, 'KG');
  assert.equal(primeiro?.USA_BALANCA, 2);
  if (primeiro?.CODBARRA) {
    // Round-trip do fluxo do scanner: CODBARRA → produto
    assert.equal(buscarProdutoPorCodigoBarra(primeiro.CODBARRA)?.CODIGO, '000010');
  }
});

checar('C000100: 68 saldos de estoque semeados (filial 000001)', () => {
  assert.equal(contarEstoque(), 68);
  assert.equal(listarEstoquePorFilial('000001').length, 68);
  assert.ok(buscarEstoquePorProduto('000010', '000001'), 'estoque do produto 000010 ausente');
});

checar('C000056/C000057: pedido 000029 com 14 itens de miúdos', () => {
  assert.equal(contarPedidos(), 1);
  assert.equal(contarItens(), 14);
  assert.equal(contarItens('000029'), 14);
  const pedido = buscarPedidoPorCodigo('000029');
  assert.equal(pedido?.CODCLIENTE, '000001');
  assert.equal(pedido?.TOTAL, 163.53);
  assert.ok(pedido?.DATA?.startsWith(hoje()), 'DATA do pedido não é hoje');
  assert.equal(listarItensDoPedido('000029').length, 14);
});

// ---------- 5. Views/filtros (parâmetros nomeados :nome) ----------

checar('listarPedidosView: join C000056 × C000007 × contagem de itens', () => {
  const pedidos = listarPedidosView();
  assert.equal(pedidos.length, 1);
  assert.equal(pedidos[0].PEDIDO, '000029');
  assert.equal(pedidos[0].CLIENTE, buscarClientePorCodigo('000001')?.APELIDO);
  assert.equal(pedidos[0].ANDAMENTO, 'Aguardando');
  assert.equal(pedidos[0].PRODUTOS, 14);
});

checar('buscarPedacoView / buscarFiltroPesagem: binds nomeados (:codigo)', () => {
  const pedido = buscarPedacoView('000029');
  assert.equal(pedido?.PEDIDO, '000029');
  assert.equal(buscarPedacoView('999999'), null);
  const filtro = buscarFiltroPesagem('000029');
  assert.equal(filtro?.CODIGO, '000029');
  assert.equal(filtro?.CODCLIENTE, '000001');
  assert.ok(filtro?.DATA?.startsWith(hoje()));
  assert.equal(buscarFiltroPesagem('999999'), null);
});

// ---------- 6. Configurações (chave-valor + round-trip) ----------

checar('Config. Gerais/Servidor: carregam os padrões com o banco vazio', () => {
  assert.deepEqual(carregarConfigGeral(), PADROES_GERAL);
  assert.deepEqual(carregarConfigServidor(), PADROES_SERVIDOR);
});

checar('Config. Gerais: salvar/carregar round-trip (booleans como 1/0)', () => {
  salvarConfigGeral({ ...PADROES_GERAL, autoBalanca: false, tamanhoCodigo: '6' });
  const geral = carregarConfigGeral();
  assert.equal(geral.autoBalanca, false);
  assert.equal(geral.autoScanner, true);
  assert.equal(geral.tamanhoCodigo, '6');
  assert.equal(obterValor(CHAVES.autoBalanca, '1'), '0'); // encoding cru na tabela
});

// ---------- 7. Upsert genérico (EMBARQUE: insert, update, ignore) ----------

checar('salvarUpsert: insert com CODIGO auto-atribuído pelo banco', () => {
  assert.equal(novoCodigoEmbarque(), 1); // tabela vazia → próximo é 1
  salvarEmbarque({ CODIGO: null, CODPEDIDO: '000029', CODIGOCLIENTE: '000001', QTDEKG: 100 });
  const criado = buscarEmbarquePorCodigo(1);
  assert.equal(criado?.CODIGO, 1);
  assert.equal(criado?.QTDEKG, 100);
  assert.equal(criado?.CODPEDIDO, '000029');
});

checar('salvarUpsert: update preserva os campos não informados', () => {
  salvarEmbarque({ CODIGO: 1, QTDEKG: 999 }); // só a chave + um campo
  const atualizado = buscarEmbarquePorCodigo(1);
  assert.equal(atualizado?.QTDEKG, 999);
  assert.equal(atualizado?.CODPEDIDO, '000029'); // permanece
  assert.equal(atualizado?.CODIGOCLIENTE, '000001');
});

checar('salvarUpsert: só-chaves vira INSERT OR IGNORE (sem efeito)', () => {
  assert.doesNotThrow(() => salvarUpsert('EMBARQUE', ['CODIGO'], { CODIGO: 1 }));
  assert.equal(buscarEmbarquePorCodigo(1)?.QTDEKG, 999); // nada mudou
});

// ---------- 8. Fluxo de pesagem (salvarPesagemEmbarque) ----------

const filtroPesagem = buscarFiltroPesagem('000029')!;
const GTIN_1 = '20000000000000000001';
const GTIN_2 = '20000000000000000002';

let codigoPesagem1 = 0;
checar('salvarPesagemEmbarque: grava com o mapeamento definido', () => {
  codigoPesagem1 = salvarPesagemEmbarque({
    codigoPedido: filtroPesagem.CODIGO,
    dataPedido: filtroPesagem.DATA!,
    codCliente: filtroPesagem.CODCLIENTE!,
    codigoProduto: '000010',
    qtde: 1,
    pesoKg: 17.5,
    gtinFrigo: GTIN_1,
    codProdutoInt: 10,
  });
  assert.ok(codigoPesagem1 >= 1, 'CODIGO não foi gerado');
  const e = buscarEmbarquePorCodigo(codigoPesagem1)!;
  assert.equal(e.CODPEDIDO, '000029');
  assert.equal(e.ROMANEIO, '000029');
  assert.equal(e.PLACA, 'AAA1234');
  assert.equal(e.DATAEMISSAO, filtroPesagem.DATA);
  assert.equal(e.CODIGOPRODUTO, '000010');
  assert.equal(e.CODIGOCLIENTE, '000001');
  assert.equal(e.QTDEPC, 1);
  assert.equal(e.QTDECX, 1);
  assert.equal(e.QTDEKG, 17.5);
  assert.equal(e.TIPOLANCAMENTO, 'M');
  assert.equal(e.GTINFRIGO, GTIN_1);
  assert.equal(e.CONSILIA, 'N');
  assert.equal(e.ALPHA, '1');
  assert.equal(e.USUARIO, 'Usu');
  assert.equal(e.STATUS, 'N');
  assert.ok(/^\d{2}:\d{2}:\d{2}$/.test(e.HORA ?? ''), `HORA inválida: ${e.HORA}`);
  assert.equal(e.CODEMPRESA, 1);
  assert.equal(e.SETOR, 3);
  assert.equal(e.TIPO, null);
  assert.equal(e.COD_PRODUTO, 10);
  assert.equal(e.VALOR, 0.00999999977648258);
  assert.equal(e.RASTREIA, 'BANDA01   BOI 000______________________________0');
  assert.equal(e.FLAG, 0);
  assert.equal(e.MARCA, null);
  assert.equal(e.UNIDNEG, '000001');
});

checar('salvarPesagemEmbarque: segundo lançamento recebe CODIGO sequencial', () => {
  const codigo2 = salvarPesagemEmbarque({
    codigoPedido: filtroPesagem.CODIGO,
    dataPedido: filtroPesagem.DATA!,
    codCliente: filtroPesagem.CODCLIENTE!,
    codigoProduto: '000011',
    qtde: 1,
    pesoKg: 12.25,
    gtinFrigo: GTIN_2,
    codProdutoInt: 11,
  });
  assert.equal(codigo2, codigoPesagem1 + 1);
});

checar('salvarPesagemEmbarque: outbox é criado na mesma transação', () => {
  assert.equal(contarOutboxNaoAceito(), 2);
  const eventos = listarOutbox(['pending']);
  assert.equal(eventos.length, 2);
  assert.equal(eventos[0]?.entity, 'embarque');
  assert.equal(eventos[0]?.sourceCodigo, codigoPesagem1);
  assert.equal(eventos[0]?.payload.CODIGO, codigoPesagem1);
});

checar('salvarPesagemEmbarque: GTIN duplicado lança o erro do fluxo', () => {
  assert.throws(
    () =>
      salvarPesagemEmbarque({
        codigoPedido: '000029',
        dataPedido: filtroPesagem.DATA!,
        codCliente: '000001',
        codigoProduto: '000010',
        qtde: 1,
        pesoKg: 17.5,
        gtinFrigo: GTIN_1, // já lançado acima
        codProdutoInt: 10,
      }),
    /item já lançado/i,
  );
});

// ---------- 9. Agregações e buscas (EMBARQUE) ----------

checar('somarKgEmbarques: total, por romaneio e por data', () => {
  assert.equal(somarKgEmbarques(), 999 + 17.5 + 12.25); // update de 100→999 + 2 pesagens
  // A linha do upsert cru tem ROMANEIO null (só CODPEDIDO foi informado) —
  // o filtro por romaneio pega apenas as 2 pesagens.
  assert.equal(somarKgEmbarques({ romaneio: '000029' }), 29.75);
  assert.equal(somarKgEmbarques({ dataEmissao: '2000-01-01' }), 0);
  assert.equal(somarKgEmbarques({ dataEmissao: filtroPesagem.DATA! }), 29.75);
});

checar('listarEmbarquesPorData / buscarEmbarques (termo parcial)', () => {
  assert.equal(listarEmbarquesPorData(filtroPesagem.DATA!).length, 2); // só as pesagens têm DATAEMISSAO
  assert.equal(buscarEmbarques('AAA1234').length, 2); // por PLACA
  assert.equal(buscarEmbarques(GTIN_2).length, 0); // GTIN não é campo de busca
});

checar('excluirEmbarque / excluirEmbarquePorGtin', () => {
  assert.equal(excluirEmbarque(1), true); // linha do upsert cru
  assert.equal(excluirEmbarque(1), false); // já não existe
  assert.equal(excluirEmbarquePorGtin(GTIN_1), true);
  assert.equal(excluirEmbarquePorGtin(GTIN_1), false);
  assert.equal(somarKgEmbarques(), 12.25); // sobrou só a 2ª pesagem
});

// ---------- 10. EMBARQUECX (miúdos) — independência da EMBARQUE ----------

checar('EMBARQUECX: mesma fábrica, tabela independente', () => {
  assert.equal(contarEmbarquesCx(), 0);
  assert.equal(novoCodigoEmbarqueCx(), 1);
  salvarEmbarqueCx({ CODIGO: null, CODPEDIDO: '000029', QTDEKG: 5 });
  assert.equal(contarEmbarquesCx(), 1);
  assert.equal(contarEmbarques(), 1); // EMBARQUE não ganhou a linha da CX
});

// ---------- 11. Transações (rollback) ----------

checar('emTransacao: erro no meio desfaz tudo (rollback)', () => {
  assert.throws(() =>
    emTransacao(() => {
      run(`INSERT INTO configuracoes (chave, valor) VALUES ('teste.transacao', 'sim')`);
      throw new Error('boom');
    }),
  /boom/,
  );
  assert.equal(obterValor('teste.transacao', 'nao'), 'nao'); // nada persistiu
});

checar('salvarPedidoComItens: pedido + itens gravados juntos', () => {
  salvarPedidoComItens(
    { CODIGO: '000900', DATA: '2026-09-30 00:00:00', CODCLIENTE: '000001', TOTAL: 30 },
    [
      { CODIGO: '000900', ITEM: '001', CODPRODUTO: '000010', QTDE: 1 },
      { CODIGO: '000900', ITEM: '002', CODPRODUTO: '000011', QTDE: 2 },
    ],
  );
  assert.equal(contarPedidos(), 2);
  assert.equal(listarItensDoPedido('000900').length, 2);
});

checar('salvarPedidoComItens: falha num item desfaz o cabeçalho (atômico)', () => {
  assert.throws(
    () =>
      salvarPedidoComItens({ CODIGO: '000901', DATA: '2026-09-30 00:00:00' }, [
        // Coluna desconhecida de propósito: o SQLite deve rejeitar o item
        // ("no such column") e a transação desfazer o cabeçalho. O cast é
        // consciente — o campo extra é justamente o que está sendo testado.
        { CODIGO: '000901', ITEM: '001', CAMPO_INEXISTENTE: 1 } as ItemPedido,
      ]),
    /CAMPO_INEXISTENTE|no such column/i,
  );
  assert.equal(buscarPedidoPorCodigo('000901'), null); // cabeçalho não persistiu
  assert.equal(contarItens('000901'), 0);
});

checar('excluirPedido / excluirItemPedido: exclusão em cascata', () => {
  assert.equal(excluirItemPedido('000900', '001'), true);
  assert.equal(excluirItemPedido('000900', '001'), false);
  assert.equal(excluirPedido('000900'), true); // remove cabeçalho + item restante
  assert.equal(contarPedidos(), 1);
  assert.equal(contarItens(), 14); // só os do pedido seed 000029
  assert.equal(excluirPedido('000900'), false);
});

// ---------- 12. Persistência em disco (fechar → reabrir) ----------

fecharDatabase();
checar('fecharDatabase(): run() volta a lançar o erro do gate', () => {
  assert.throws(() => run('SELECT 1'), /não inicializado/i);
});

await initDatabase(); // reabre o MESMO arquivo — não re-aplica migrations
checar('reabrir o banco: dados persistidos, user_version intacto', () => {
  assert.equal(getOne<{ user_version: number }>('PRAGMA user_version')?.user_version, 15);
  assert.equal(carregarConfigGeral().tamanhoCodigo, '6'); // config da seção 6
  assert.equal(carregarConfigGeral().autoBalanca, false);
  assert.equal(contarClientes(), 1);
  assert.equal(contarProdutos(), 14);
  assert.equal(contarEstoque(), 68);
  assert.equal(contarPedidos(), 1);
  assert.equal(contarEmbarques(), 1); // pesagem 2 (12.25 kg)
  assert.equal(somarKgEmbarques(), 12.25);
});

// ---------- 13. resetDatabase (Limpar Tudo) ----------

await resetDatabase();
checar('resetDatabase(): arquivo recriado do zero, migrations + seeds re-aplicados', () => {
  assert.equal(getOne<{ user_version: number }>('PRAGMA user_version')?.user_version, 15);
  assert.equal(contarClientes(), 1);
  assert.equal(contarProdutos(), 14);
  assert.equal(contarEstoque(), 68);
  assert.equal(contarPedidos(), 1);
  assert.equal(contarItens('000029'), 14);
  assert.equal(contarEmbarques(), 0); // pesagens não voltam
  assert.deepEqual(carregarConfigGeral(), PADROES_GERAL); // config não volta
});

// ---------- Resumo ----------

fecharDatabase();
fs.rmSync(DIRETORIO, { recursive: true, force: true });

console.log(`\n${ok}/${ok + falhas.length} verificações passaram`);
if (falhas.length > 0) {
  console.error('\nFALHAS:');
  for (const nome of falhas) console.error(`  - ${nome}`);
  process.exitCode = 1;
} else {
  console.log('Banco validado em runtime: migrations, seeds, repositórios e persistência OK.');
}
