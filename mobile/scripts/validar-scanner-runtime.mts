/**
 * Validação de runtime da captura contínua do scanner mobile.
 *
 * O expo-camera é substituído somente pela fronteira stubada em hooks-app.mjs;
 * a PesagemScreen, o parser e o SQLite continuam sendo os módulos reais.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const diretorioBanco = path.join(os.tmpdir(), `easily-validacao-scanner-${process.pid}`);
fs.rmSync(diretorioBanco, { recursive: true, force: true });
process.env.EASILY_SQLITE_DIR = diretorioBanco;

const { initDatabase, fecharDatabase } = await import('../src/db/database.ts');
const { listarEmbarquesPorNome } = await import('../src/db/repositorios/embarques.ts');
const { default: PesagemScreen } = await import('../src/components/PesagemScreen.tsx');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TestRenderer = (await import('react-test-renderer')) as any;

type NoJson = {
  type?: string;
  props?: Record<string, unknown>;
  children?: Array<NoJson | string | number>;
};

function textosDe(no: NoJson | string | number | null | undefined): string[] {
  if (no === null || no === undefined) return [];
  if (typeof no === 'string' || typeof no === 'number') return [String(no)];
  const proprio = typeof no.children === 'string' ? [no.children] : [];
  const filhos = (Array.isArray(no.children) ? no.children : []).flatMap(textosDe);
  return [...proprio, ...filhos];
}

function achar(
  no: NoJson | string | number | null | undefined,
  tipo: string,
  texto?: string,
): NoJson | null {
  if (!no || typeof no !== 'object') return null;
  if (no.type === tipo && (!texto || textosDe(no).join('').includes(texto))) return no;
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    const encontrado = achar(filho, tipo, texto);
    if (encontrado) return encontrado;
  }
  return null;
}

function arvore(raiz: unknown): NoJson | null {
  return (raiz as { toJSON: () => NoJson | null }).toJSON();
}

function conferir(nome: string, condicao: boolean): void {
  assert.ok(condicao, nome);
  console.log(`  ok  ${nome}`);
}

await initDatabase();

let raiz: any;
await act(async () => {
  raiz = TestRenderer.create(
    React.createElement(PesagemScreen, {
      mudarTela: () => undefined,
      autoScanner: true,
      codigoFiltro: '000029',
      codClienteFiltro: '000007',
      dataFiltro: '2026-01-01',
    }),
  );
});

try {
  conferir('scanner não monta câmera antes do toque', achar(arvore(raiz), 'camera-view') === null);

  const iniciar = achar(arvore(raiz), 'pressable', 'SCANEAR');
  assert.ok(iniciar?.props?.onPress, 'botão SCANEAR sem onPress');
  await act(async () => {
    (iniciar!.props!.onPress as () => void)();
  });

  let camera = achar(arvore(raiz), 'camera-view');
  conferir('toque em SCANEAR monta a câmera', camera !== null);
  assert.ok(camera?.props?.onBarcodeScanned, 'CameraView sem callback contínuo');

  const codigoA = '00001701179001011234';
  const codigoB = '00001801179001011235';
  const ler = camera!.props!.onBarcodeScanned as (resultado: { data: string }) => void;

  await act(async () => {
    ler({ data: codigoA });
    ler({ data: codigoA });
  });
  conferir(
    'frames repetidos da mesma etiqueta geram um único lançamento',
    listarEmbarquesPorNome('000029').filter((registro) => registro.GTINFRIGO === codigoA).length === 1,
  );

  camera = achar(arvore(raiz), 'camera-view');
  assert.ok(camera?.props?.onBarcodeScanned, 'câmera desmontada após a primeira leitura');
  await act(async () => {
    (camera!.props!.onBarcodeScanned as (resultado: { data: string }) => void)({ data: codigoB });
  });
  conferir(
    'código diferente continua sendo processado',
    listarEmbarquesPorNome('000029').filter((registro) => registro.GTINFRIGO === codigoB).length === 1,
  );

  camera = achar(arvore(raiz), 'camera-view');
  await act(async () => {
    (camera!.props!.onBarcodeScanned as (resultado: { data: string }) => void)({ data: 'nao-e-etiqueta' });
  });
  conferir('código inválido não desmonta a câmera', achar(arvore(raiz), 'camera-view') !== null);

  const parar = achar(arvore(raiz), 'pressable', 'PARAR');
  assert.ok(parar?.props?.onPress, 'botão PARAR sem onPress');
  await act(async () => {
    (parar!.props!.onPress as () => void)();
  });
  conferir('PARAR desmonta a câmera', achar(arvore(raiz), 'camera-view') === null);

  const reiniciar = achar(arvore(raiz), 'pressable', 'SCANEAR');
  assert.ok(reiniciar?.props?.onPress, 'botão SCANEAR indisponível após PARAR');
  await act(async () => {
    (reiniciar!.props!.onPress as () => void)();
  });

  camera = achar(arvore(raiz), 'camera-view');
  assert.ok(camera?.props?.onMountError, 'CameraView sem tratamento de erro de montagem');
  await act(async () => {
    (camera!.props!.onMountError as (evento: { message: string }) => void)({
      message: 'Câmera indisponível para validação',
    });
  });

  const fallback = achar(arvore(raiz), 'pressable', 'LANÇAR MANUALMENTE');
  assert.ok(fallback?.props?.onPress, 'erro de câmera sem fallback manual');
  await act(async () => {
    (fallback!.props!.onPress as () => void)();
  });
  conferir('fallback manual desmonta a câmera', achar(arvore(raiz), 'camera-view') === null);
  conferir('fallback manual exibe a entrada digitável', achar(arvore(raiz), 'text-input') !== null);

  const voltarParaLeitura = achar(arvore(raiz), 'pressable', 'Lançar');
  assert.ok(voltarParaLeitura?.props?.onPress, 'alternância para modo Ler sem onPress');
  await act(async () => {
    (voltarParaLeitura!.props!.onPress as () => void)();
  });

  const iniciarAntesDeDesmontar = achar(arvore(raiz), 'pressable', 'SCANEAR');
  assert.ok(iniciarAntesDeDesmontar?.props?.onPress, 'botão SCANEAR indisponível após alternância');
  await act(async () => {
    (iniciarAntesDeDesmontar!.props!.onPress as () => void)();
  });
  conferir('scanner volta a montar após alternância de modo', achar(arvore(raiz), 'camera-view') !== null);

  act(() => {
    raiz.unmount();
  });
  conferir('desmontar a tela com o scanner ativo encerra sem erro', arvore(raiz) === null);
  raiz = null;
} finally {
  if (raiz) {
    act(() => {
      raiz.unmount();
    });
  }
  fecharDatabase();
  fs.rmSync(diretorioBanco, { recursive: true, force: true });
}

console.log(
  'Scanner mobile validado: sessão contínua, deduplicação, fluxo real, parada, fallback e desmontagem OK.',
);
