/**
 * Validação de runtime do gate de navegação (App.tsx + AppContext + telas).
 *
 * Monta o App REAL (React 19 + react-test-renderer) dentro do Node, com
 * apenas a fronteira nativa stubada (hooks-app.mjs → ./stubs): o banco é o
 * SQLite real do node:sqlite (stub do expo-sqlite já validado pelo
 * validar-db-runtime.mts), o AppContext/gate/TelaBanco/Navegacao/Layout/
 * HomeScreen são o código do app de verdade.
 *
 * Cenários:
 * 1. Feliz — TelaBanco (spinner) → banco pronto → navegação liberada; rotas
 *    do stack registradas; TelaHome montada lendo o banco real (pedido seed
 *    000029 visível); clique no pedido → navigate('pesagem').
 * 2. Erro — banco apontado p/ caminho inválido → TelaBanco erro + mensagem
 *    + botão Tentar Novamente; navegação bloqueada.
 * 3. Recuperação — "Tentar Novamente" com caminho válido → gate libera.
 *
 * Uso (na pasta mobile/):
 *   node --experimental-transform-types --import ./scripts/hooks-app.mjs scripts/validar-gate-runtime.mts
 * (ou `npm run validar:gate`)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';

// Node tem fetch, timers e todo o necessário; o react-test-renderer só
// precisa do flag de ambiente do act().
(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// ---------- Diretórios de banco por cenário ----------
// Antes de importar qualquer módulo do app (o stub lê a env a cada acesso).
const dirBom = path.join(os.tmpdir(), `easily-validacao-gate-ok-${process.pid}`);
const dirRuim = path.join(os.tmpdir(), `easily-validacao-gate-ruim-${process.pid}`);
fs.rmSync(dirBom, { recursive: true, force: true });
fs.rmSync(dirRuim, { recursive: true, force: true });
fs.writeFileSync(dirRuim, 'arquivo no lugar do diretório — força EEXIST no mkdirSync');
process.env.EASILY_SQLITE_DIR = dirBom;

// App real + closes de apoio (hooks redirecionam a fronteira nativa).
const { default: App } = await import('../App.tsx');
const { fecharDatabase } = await import('../src/db/database');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const TestRenderer = (await import('react-test-renderer')) as any;
const stubStack = (await import('./stubs/react-navigation-native-stack.cjs')) as {
  __estadoStack: { rotas: { nome: string }[]; screenOptions: Record<string, unknown> | null };
  __limparRegistros: () => void;
};
const stubNav = (await import('./stubs/react-navigation-native.cjs')) as {
  __estadoNavegacao: { navegadoPara: string | null };
};

const ROTAS_ESPERADAS = [
  'home',
  'configuracao',
  'config-balanca',
  'config-servidor',
  'pesagem',
  'pesagem-manual',
  'lancamento-desossa-miudos',
  'sincronizacao',
  'relatorios',
  'relatorio-detalhado',
  'relatorio-producao',
  'relatorio-estoque',
];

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

// ---------- Caminhadores da árvore renderizada (toJSON) ----------

interface NoJson {
  type?: string;
  props?: Record<string, unknown>;
  children?: Array<NoJson | string | number>;
}

function textosDe(no: NoJson | string | number | null | undefined): string[] {
  if (no === null || no === undefined) return [];
  if (typeof no === 'string') return [no];
  if (typeof no === 'number') return [String(no)]; // ex.: {item.PRODUTOS} vira number
  const proprios = typeof no.children === 'string' ? [no.children] : [];
  const filhos = (Array.isArray(no.children) ? no.children : []).flatMap(textosDe);
  return [... proprios, ...filhos];
}

/** Primeiro nó do tipo dado cuja subárvore contém o texto. */
function acharComTexto(
  no: NoJson | string | number | null | undefined,
  tipo: string,
  texto: string,
): NoJson | null {
  if (!no || typeof no !== 'object') return null;
  // Junta as folhas em ordem: <Text>{14} produtos</Text> tem as folhas
  // [14, ' produtos'] — o texto completo só aparece na concatenação.
  if (no.type === tipo && textosDe(no).join('').includes(texto)) return no;
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    const achado = acharComTexto(filho, tipo, texto);
    if (achado) return achado;
  }
  return null;
}

function contemTexto(no: NoJson | null | undefined, texto: string): boolean {
  return acharComTexto(no, 'text', texto) !== null;
}

function arvore(raiz: unknown): NoJson | null {
  return (raiz as { toJSON: () => NoJson | null }).toJSON();
}

// ---------- Cenário 1: inicialização feliz ----------

console.log('Cenário 1 — banco pronto libera a navegação\n');

let raiz: unknown;
act(() => {
  raiz = TestRenderer.create(React.createElement(App));
});

checar('gate: TelaBanco com spinner enquanto statusBanco=iniciando', () => {
  const json = arvore(raiz);
  assert.ok(contemTexto(json, 'Iniciando banco de dados local...'), 'spinner não renderizado');
  assert.ok(acharComTexto(json, 'navigation-container', '') === null, 'navegação não devia estar montada');
  assert.ok(!contemTexto(json, '000029'), 'home não devia estar renderizada');
});

await act(async () => {}); // resolve initDatabase → statusBanco='pronto' → Navegacao

checar('gate: NavigationContainer montado após banco pronto', () => {
  const json = arvore(raiz);
  assert.ok(json, 'árvore vazia');
  const nav = acharComTexto(json, 'navigation-container', '');
  assert.ok(nav, 'NavigationContainer não montado');
});

checar('navegação: 10 rotas do stack na ordem esperada, header oculto', () => {
  assert.deepEqual(
    stubStack.__estadoStack.rotas.map((r) => r.nome),
    ROTAS_ESPERADAS,
  );
  assert.equal(stubStack.__estadoStack.screenOptions?.headerShown, false);
});

checar('navegação: rota inicial é a home e TelaHome renderiza o pedido seed do banco real', () => {
  const json = arvore(raiz);
  const navegador = acharComTexto(json, 'navegador', '');
  assert.equal(navegador?.props?.['data-rota-inicial'], 'home');
  // HomeScreen leu o C000056/C000057 de verdade: pedido, andamento, contagem
  // de itens (alias PRODUTOS da view) e o OBS1 do seed.
  assert.ok(contemTexto(json, '000029'), 'pedido 000029 não renderizado');
  assert.ok(contemTexto(json, 'Aguardando'), 'ANDAMENTO não renderizado');
  assert.ok(contemTexto(json, '14 produtos'), 'PRODUTOS não renderizado');
  assert.ok(contemTexto(json, '000106192'), 'OBS1 do seed não renderizado');
});

checar('home: clicar no pedido navega para a pesagem (aplicarFiltro + navigate)', () => {
  const json = arvore(raiz);
  const linha = acharComTexto(json, 'pressable', '000029');
  assert.ok(linha?.props?.onPress, 'Pressable do pedido sem onPress');
  act(() => {
    (linha!.props!.onPress as () => void)();
  });
  assert.equal(stubNav.__estadoNavegacao.navegadoPara, 'pesagem');
});

// ---------- Cenário 2: falha do banco ----------

console.log('\nCenário 2 — falha do banco bloqueia a navegação\n');

act(() => {
  (raiz as { unmount: () => void }).unmount();
});
fecharDatabase();
process.env.EASILY_SQLITE_DIR = dirRuim; // caminho inválido → initDatabase rejeita

let raizErro: unknown;
await act(async () => {
  raizErro = TestRenderer.create(React.createElement(App));
});

checar('gate: TelaBanco de erro com mensagem + Tentar Novamente', () => {
  const json = arvore(raizErro);
  assert.ok(contemTexto(json, 'Falha ao iniciar o banco de dados'), 'tela de erro não renderizada');
  assert.ok(contemTexto(json, 'EEXIST'), 'mensagem do erroBanco não renderizada');
  assert.ok(acharComTexto(json, 'pressable', 'Tentar Novamente'), 'botão Tentar Novamente ausente');
  assert.ok(
    acharComTexto(json, 'navigation-container', '') === null,
    'navegação devia estar bloqueada',
  );
  assert.ok(!contemTexto(json, '000029'), 'home não devia renderizar sem banco');
});

// ---------- Cenário 3: recuperação via Tentar Novamente ----------

console.log('\nCenário 3 — Tentar Novamente recupera o gate\n');

process.env.EASILY_SQLITE_DIR = dirBom; // caminho válido de volta
stubStack.__limparRegistros();
stubNav.__estadoNavegacao.navegadoPara = null;

await act(async () => {
  const botao = acharComTexto(arvore(raizErro), 'pressable', 'Tentar Novamente');
  (botao?.props?.onPress as () => void)();
});

checar('gate: Tentar Novamente re-inicializa e libera a navegação', () => {
  const json = arvore(raizErro);
  assert.ok(acharComTexto(json, 'navigation-container', ''), 'navegação não liberada');
  assert.ok(contemTexto(json, '000029'), 'home não renderizada após recuperação');
  assert.deepEqual(
    stubStack.__estadoStack.rotas.map((r) => r.nome),
    ROTAS_ESPERADAS,
  );
});

// ---------- Resumo + limpeza ----------

// Desmonta o App antes de fechar o banco para executar o cleanup do auto-sync
// local (listener NetInfo + interval) e não deixar o processo de validação vivo.
(raizErro as { unmount: () => void }).unmount();
fecharDatabase();
fs.rmSync(dirBom, { recursive: true, force: true });
fs.rmSync(dirRuim, { recursive: true, force: true });

console.log(`\n${ok}/${ok + falhas.length} verificações passaram`);
if (falhas.length > 0) {
  console.error('\nFALHAS:');
  for (const nome of falhas) console.error(`  - ${nome}`);
  process.exitCode = 1;
} else {
  console.log('Gate validado em runtime: estados do banco, liberação da navegação, rotas e recuperação OK.');
}
