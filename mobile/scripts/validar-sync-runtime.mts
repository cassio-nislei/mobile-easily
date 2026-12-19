/**
 * Validação de runtime do outbox mobile e do contrato /api/mobile-sync/events.
 *
 * Usa o banco real do app e injeta somente o transporte HTTP para verificar
 * atomicidade, formato do lote, confirmação Firebird e retenção de estados
 * rejeitados/conflitantes.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const diretorio = path.join(os.tmpdir(), `easily-validacao-sync-${process.pid}`);
fs.rmSync(diretorio, { recursive: true, force: true });
process.env.EASILY_SQLITE_DIR = diretorio;

const { initDatabase, fecharDatabase } = await import('../src/db/database');
const { carregarConfigServidor, salvarConfigServidor, PADROES_SERVIDOR } =
  await import('../src/db/repositorios/configuracoes');
const { buscarFiltroPesagem } = await import('../src/db/repositorios/pedidosView');
const { salvarPesagemEmbarque } = await import('../src/db/repositorios/embarques');
const { flushQueue, getPendingCount } = await import('../src/utils/offlineQueue');

const falhas: string[] = [];
let ok = 0;

function checar(nome: string, fn: () => void | Promise<void>): Promise<void> {
  return Promise.resolve()
    .then(fn)
    .then(
      () => {
        ok++;
        console.log(`  ok  ${nome}`);
      },
      (erro) => {
        falhas.push(nome);
        console.error(`FALHOU  ${nome}`);
        console.error(erro instanceof Error ? `        ${erro.message}` : `        ${erro}`);
      },
    );
}

await initDatabase();
const filtro = buscarFiltroPesagem('000029');
assert.ok(filtro?.DATA && filtro.CODCLIENTE);
salvarConfigServidor({
  ...PADROES_SERVIDOR,
  url: 'http://sync-runtime.test',
  token: 'runtime-token',
});

const fetchOriginal = globalThis.fetch;
let ultimoRequest: { url: string; body: any; headers: Headers } | null = null;

globalThis.fetch = async (input, init) => {
  const body = JSON.parse(String(init?.body ?? '{}')) as {
    schemaVersion: number;
    deviceId: string;
    operations: Array<{ operationId: string }>;
  };
  ultimoRequest = {
    url: String(input),
    body,
    headers: new Headers(init?.headers),
  };
  return new Response(
    JSON.stringify({
      success: true,
      results: body.operations.map((operation) => ({
        operationId: operation.operationId,
        status: 'accepted',
      })),
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
};

try {
  await checar('outbox começa vazio', async () => {
    assert.equal(await getPendingCount(), 0);
  });

  await checar('pesagem cria um evento pendente', async () => {
    salvarPesagemEmbarque({
      codigoPedido: filtro!.CODIGO,
      dataPedido: filtro!.DATA!,
      codCliente: filtro!.CODCLIENTE!,
      codigoProduto: '000010',
      qtde: 1,
      pesoKg: 10.5,
      gtinFrigo: '20000000000000000101',
      codProdutoInt: 10,
    });
    assert.equal(await getPendingCount(), 1);
  });

  await checar('flush envia o contrato mobile e aceita o lote', async () => {
    const resultado = await flushQueue();
    assert.deepEqual(resultado, { success: 1, failed: 0 });
    assert.equal(await getPendingCount(), 0);
    assert.equal(ultimoRequest?.url, 'http://sync-runtime.test/api/mobile-sync/events');
    assert.equal(ultimoRequest?.body.schemaVersion, 1);
    assert.ok(ultimoRequest?.body.deviceId);
    assert.equal(ultimoRequest?.body.operations.length, 1);
    assert.equal(ultimoRequest?.headers.get('x-api-key'), 'runtime-token');
    assert.equal(ultimoRequest?.headers.get('authorization'), 'Bearer runtime-token');
  });

  globalThis.fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as {
      operations: Array<{ operationId: string }>;
    };
    ultimoRequest = {
      url: String(input),
      body,
      headers: new Headers(init?.headers),
    };
    return new Response(
      JSON.stringify({
        results: body.operations.map((operation) => ({
          operationId: operation.operationId,
          status: 'already_processed',
        })),
      }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };

  await checar('replay already_processed também remove o evento', async () => {
    salvarPesagemEmbarque({
      codigoPedido: filtro!.CODIGO,
      dataPedido: filtro!.DATA!,
      codCliente: filtro!.CODCLIENTE!,
      codigoProduto: '000011',
      qtde: 1,
      pesoKg: 11.5,
      gtinFrigo: '20000000000000000102',
      codProdutoInt: 11,
    });
    assert.equal(await getPendingCount(), 1);
    const resultado = await flushQueue();
    assert.deepEqual(resultado, { success: 1, failed: 0 });
    assert.equal(await getPendingCount(), 0);
  });

  globalThis.fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { operations: Array<{ operationId: string }> };
    ultimoRequest = {
      url: String(input),
      body,
      headers: new Headers(init?.headers),
    };
    return new Response(JSON.stringify({
      results: body.operations.map((operation) => ({
        operationId: operation.operationId,
        status: 'rejected',
        code: 'MISSING_NATURAL_KEY',
        message: 'GTINFRIGO ausente',
      })),
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  await checar('rejected permanece no outbox e não é limpo', async () => {
    salvarPesagemEmbarque({
      codigoPedido: filtro!.CODIGO,
      dataPedido: filtro!.DATA!,
      codCliente: filtro!.CODCLIENTE!,
      codigoProduto: '000012',
      qtde: 1,
      pesoKg: 12.5,
      gtinFrigo: '20000000000000000103',
      codProdutoInt: 12,
    });
    const resultado = await flushQueue();
    assert.deepEqual(resultado, { success: 0, failed: 1 });
    assert.equal(await getPendingCount(), 1);
  });

  globalThis.fetch = async (input, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { operations: Array<{ operationId: string }> };
    ultimoRequest = {
      url: String(input),
      body,
      headers: new Headers(init?.headers),
    };
    return new Response(JSON.stringify({
      results: body.operations.map((operation) => ({
        operationId: operation.operationId,
        status: 'conflict',
        code: 'GTIN_CONFLICT',
        message: 'GTIN já existe com dados diferentes',
      })),
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  await checar('conflict permanece no outbox para revisão', async () => {
    salvarPesagemEmbarque({
      codigoPedido: filtro!.CODIGO,
      dataPedido: filtro!.DATA!,
      codCliente: filtro!.CODCLIENTE!,
      codigoProduto: '000013',
      qtde: 1,
      pesoKg: 13.5,
      gtinFrigo: '20000000000000000104',
      codProdutoInt: 13,
    });
    const resultado = await flushQueue();
    assert.deepEqual(resultado, { success: 0, failed: 1 });
    assert.equal(await getPendingCount(), 2);
  });
} finally {
  globalThis.fetch = fetchOriginal;
  fecharDatabase();
  fs.rmSync(diretorio, { recursive: true, force: true });
}

if (falhas.length > 0) {
  console.error(`\n${falhas.length} falha(s)`);
  process.exitCode = 1;
}

console.log(`\n${ok}/${ok + falhas.length} verificações passaram`);
