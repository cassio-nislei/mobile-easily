/**
 * Validação de runtime do RELATÓRIO DE PRODUÇÃO (repositório + tela real).
 *
 * Monta o componente real no react-test-renderer e confere o formato pedido:
 *
 *   código produto  qtdepc  qtdecx  qtdekg
 *   000011 FIGADO       4       1   25,47
 *   000011 FIGADO       3       1   19,78
 *   000017 BUCHO        2       1   20,50
 *   000017 BUCHO        3       1   22,00
 *
 *   código produto  qtdepc  qtdecx  qtdekg
 *   000011 FIGADO       7       2   45,25
 *   000017 BUCHO        5       2   42,50
 *
 *   total geral        12       4   87,75
 *
 * Regras verificadas:
 * 1. Detalhe ordenado CRESCENTE pelo código do produto (comparação numérica
 *    sem zeros à esquerda).
 * 2. Totais por produto consolidados e total geral corretos.
 * 3. Tela: detalhe → totais por produto → total geral, nessa ordem.
 * 4. Tela: tabelas DESOSSA e MIÚDOS separadas; só a que tem dados aparece.
 * 5. Tela: filtro por data (texto DD/MM/AAAA, dia anterior/seguinte, hoje).
 * 6. Home: botão "Produção" chama a nova tela.
 *
 * Uso (na pasta mobile/):
 *   node --experimental-transform-types --import ./scripts/hooks-app.mjs scripts/validar-relatorio-producao-runtime.mts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

// Rede simulada: o servidor responde vazio (sem lançamentos), para a validação
// ser determinística e não depender de rede. O relatório do banco local do
// aparelho continua sendo exibido — é o comportamento offline-first da tela.
globalThis.fetch = (async () => ({
  ok: true,
  status: 200,
  headers: {
    get: (nome: string) =>
      nome.toLowerCase() === 'content-type' ? 'application/json' : null,
  },
  json: async () => ({
    success: true,
    data: [],
    pagination: { page: 1, limit: 500, total: 0, totalPages: 1 },
  }),
  text: async () => '',
})) as unknown as typeof fetch;

const diretorioBanco = path.join(os.tmpdir(), `easily-validacao-relatorio-producao-${process.pid}`);
fs.rmSync(diretorioBanco, { recursive: true, force: true });
process.env.EASILY_SQLITE_DIR = diretorioBanco;

const { initDatabase, fecharDatabase } = await import('../src/db/database.ts');
const { default: RelatorioProducaoScreen } = await import(
  '../src/components/RelatorioProducaoScreen.tsx'
);
const { default: HomeScreen } = await import('../src/components/HomeScreen.tsx');
const {
  salvarLancamentoDesossa,
  salvarLancamentoMiudos,
  listarDetalheProducao,
  resumirProducao,
  listarResumoProducao,
  compararCodigoProduto,
} = await import('../src/db/repositorios/desossaMiudos.ts');
const { obterDataLocalISO, deslocarDataISO } = await import('../src/utils/datasProducao.ts');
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
  const filhos = Array.isArray(no.children) ? no.children : [];
  return [...proprio, ...filhos.flatMap(textosDe)];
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

/** Primeiro nó cujo|accessibilityLabel bate (Pressables do filtro de data). */
function acharPorLabel(no: NoJson | null | undefined, rotulo: string): NoJson | null {
  if (!no || typeof no !== 'object') return null;
  if (no.props?.accessibilityLabel === rotulo) return no;
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    const encontrado = acharPorLabel(filho, rotulo);
    if (encontrado) return encontrado;
  }
  return null;
}

/** Primeiro nó cuja propriedade informada tem o valor esperado. */
function acharPorProp(
  no: NoJson | null | undefined,
  tipo: string,
  prop: string,
  valor: string,
): NoJson | null {
  if (!no || typeof no !== 'object') return null;
  if (no.type === tipo && no.props?.[prop] === valor) return no;
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    const encontrado = acharPorProp(filho, tipo, prop, valor);
    if (encontrado) return encontrado;
  }
  return null;
}

function coletar(no: NoJson | null, tipo: string): NoJson[] {
  const achados: NoJson[] = [];
  if (!no || typeof no !== 'object') return achados;
  if (no.type === tipo) achados.push(no);
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    achados.push(...coletar(filho, tipo));
  }
  return achados;
}

function arvore(raiz: unknown): NoJson | null {
  return (raiz as { toJSON: () => NoJson | null }).toJSON();
}

/** Todos os textos (folhas) na ordem em que aparecem na tela. */
function folhas(no: NoJson | null): string[] {
  return textosDe(no);
}

function textoContinuo(no: NoJson | null): string {
  return textosDe(no).join('');
}

let passou = 0;
const falhas: string[] = [];

function conferir(nome: string, condicao: boolean, detalhe?: string): void {
  if (condicao) {
    passou += 1;
    console.log(`  ok  ${nome}`);
  } else {
    falhas.push(nome);
    console.error(`  FALHOU  ${nome}${detalhe ? ` — ${detalhe}` : ''}`);
  }
}

/**
 * Dispara um evento de digitação e deixa os efeitos/microtarefas pendentes
 * (recarregamento do relatório) serem concluídos antes de continuar.
 */
async function digitar(no: NoJson | null, valor: string): Promise<void> {
  assert.ok(no?.props?.onChangeText, 'TextInput sem onChangeText');
  await act(async () => {
    (no!.props!.onChangeText as (v: string) => void)(valor);
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  });
}

/** Dispara um onPress e espera o recarregamento assíncrono da tela terminar. */
async function apertar(no: NoJson | null): Promise<void> {
  assert.ok(no?.props?.onPress, 'Pressable sem onPress');
  await act(async () => {
    (no!.props!.onPress as () => void)();
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  });
}

await initDatabase();

const hojeISO = obterDataLocalISO();
const ontemISO = deslocarDataISO(hojeISO, -1);

console.log(`\n[relatório de produção] hoje=${hojeISO}\n`);

// ---------------------------------------------------------------------------
// Semente: os números do exemplo pedido pelo usuário.
// ---------------------------------------------------------------------------

let gtin = 0;
const novoGtin = () => {
  gtin += 1;
  return `7891000000${String(gtin).padStart(6, '0')}10101260001`;
};

salvarLancamentoDesossa({
  codigoProduto: '000011',
  dataEmissao: hojeISO,
  dataAtual: hojeISO,
  qtde: 4,
  pesoKg: 25.47,
  gtinFrigo: novoGtin(),
  codProdutoInt: 11,
});
salvarLancamentoDesossa({
  codigoProduto: '000011',
  dataEmissao: hojeISO,
  dataAtual: hojeISO,
  qtde: 3,
  pesoKg: 19.78,
  gtinFrigo: novoGtin(),
  codProdutoInt: 11,
});
salvarLancamentoDesossa({
  codigoProduto: '000017',
  dataEmissao: hojeISO,
  dataAtual: hojeISO,
  qtde: 2,
  pesoKg: 20.5,
  gtinFrigo: novoGtin(),
  codProdutoInt: 17,
});
salvarLancamentoDesossa({
  codigoProduto: '000017',
  dataEmissao: hojeISO,
  dataAtual: hojeISO,
  qtde: 3,
  pesoKg: 22,
  gtinFrigo: novoGtin(),
  codProdutoInt: 17,
});

// Um lançamento de MIÚDOS (outra tabela) para conferir a separação.
salvarLancamentoMiudos({
  codigoProduto: '000011',
  dataEmissao: hojeISO,
  dataAtual: hojeISO,
  qtde: 1,
  pesoKg: 5,
  gtinFrigo: novoGtin(),
  codProdutoInt: 11,
});

// Lançamento de ontem: não pode aparecer no relatório de hoje.
salvarLancamentoDesossa({
  codigoProduto: '000017',
  dataEmissao: ontemISO,
  dataAtual: ontemISO,
  qtde: 9,
  pesoKg: 99,
  gtinFrigo: novoGtin(),
  codProdutoInt: 17,
});

let raiz: any;
try {
  // -------------------------------------------------------------------------
  // 1. Repositório: detalhe ordenado por código de produto
  // -------------------------------------------------------------------------
  const detalhe = listarDetalheProducao('desossa', hojeISO);
  conferir('1. detalhe da desossa traz 4 lançamentos do dia', detalhe.length === 4, `n=${detalhe.length}`);
  conferir(
    '1b. detalhe ordenado crescente pelo código do produto',
    detalhe.map((d) => d.codigoProduto).join(',') === '000011,000011,000017,000017',
    detalhe.map((d) => d.codigoProduto).join(','),
  );
  conferir(
    '1c. nome do produto vem do espelho de produtos (C000025)',
    detalhe[0]?.nomeProduto === 'FIGADO' && detalhe[2]?.nomeProduto === 'BUCHO',
    `${detalhe[0]?.nomeProduto} / ${detalhe[2]?.nomeProduto}`,
  );
  conferir(
    '1d. lançamento de ontem não entra no dia',
    listarDetalheProducao('desossa', ontemISO).length === 1,
  );
  conferir(
    '1e. comparação de código ignora zeros à esquerda (2 < 11)',
    compararCodigoProduto('000002', '000011') < 0 &&
      compararCodigoProduto('11', '2') > 0 &&
      compararCodigoProduto('000011', '000011') === 0,
  );

  // -------------------------------------------------------------------------
  // 2. Consolidação: totais por produto + total geral
  // -------------------------------------------------------------------------
  const { totaisPorProduto, totalGeral } = resumirProducao(detalhe);
  conferir(
    '2. totais por produto: 000011 = 7 pc / 2 cx / 45,25 kg',
    totaisPorProduto[0]?.qtdePc === 7 &&
      totaisPorProduto[0]?.qtdeCx === 2 &&
      Math.abs(totaisPorProduto[0]?.qtdeKg - 45.25) < 0.001,
    JSON.stringify(totaisPorProduto[0]),
  );
  conferir(
    '2b. totais por produto: 000017 = 5 pc / 2 cx / 42,50 kg',
    totaisPorProduto[1]?.qtdePc === 5 &&
      totaisPorProduto[1]?.qtdeCx === 2 &&
      Math.abs(totaisPorProduto[1]?.qtdeKg - 42.5) < 0.001,
    JSON.stringify(totaisPorProduto[1]),
  );
  conferir(
    '2c. total geral = 12 pc / 4 cx / 87,75 kg',
    totalGeral.qtdePc === 12 &&
      totalGeral.qtdeCx === 4 &&
      Math.abs(totalGeral.qtdeKg - 87.75) < 0.001,
    JSON.stringify(totalGeral),
  );

  const resumo = listarResumoProducao(hojeISO);
  conferir(
    '2d. resumo traz as duas tabelas (desossa e miudos)',
    resumo.length === 2 && resumo[0].tabela === 'desossa' && resumo[1].tabela === 'miudos',
  );

  // -------------------------------------------------------------------------
  // 3. Tela real: montagem e conteúdo
  // -------------------------------------------------------------------------
  await act(async () => {
    raiz = TestRenderer.create(
      React.createElement(RelatorioProducaoScreen, { mudarTela: () => undefined }),
    );
  });
  let arv = arvore(raiz);
  const texto = textoContinuo(arv);
  conferir('3. tela mostra o título RELATÓRIO DE PRODUÇÃO', texto.includes('RELATÓRIO DE PRODUÇÃO'));
  conferir(
    '3b. tela mostra o cabeçalho de colunas',
    texto.includes('CÓDIGO PRODUTO') &&
      texto.includes('QTDE PC') &&
      texto.includes('QTDE CX') &&
      texto.includes('QTDE KG'),
    texto.slice(0, 300),
  );
  conferir('3c. tela separa as tabelas DESOSSA e MIÚDOS', texto.includes('DESOSSA') && texto.includes('MIÚDOS'));
  conferir('3d. total geral formatado no padrão brasileiro', texto.includes('87,75'), texto.slice(0, 200));

  // Ordem das linhas na tela: detalhe -> totais por produto -> total geral.
  const folhasTela = folhas(arv);
  const pos = (valor: string) => folhasTela.indexOf(valor);
  conferir(
    '3e. ordem do detalhe (25,47 -> 19,78 -> 20,50 -> 22,00)',
    pos('25,47') < pos('19,78') && pos('19,78') < pos('20,50') && pos('20,50') < pos('22,00'),
    folhasTela.join('|'),
  );
  conferir(
    '3f. ordem dos totais por produto depois do detalhe (45,25 -> 42,50)',
    pos('22,00') < pos('45,25') && pos('45,25') < pos('42,50'),
    folhasTela.join('|'),
  );
  conferir(
    '3g. total geral (87,75) depois dos totais por produto',
    pos('42,50') < pos('87,75'),
    folhasTela.join('|'),
  );
  conferir(
    '3h. linha do total geral traz os 12 pc / 4 cx',
    folhasTela.includes('12') && folhasTela.includes('4'),
  );
  conferir(
    '3i. total geral do conjunto (desossa + miúdos) = 92,75',
    folhasTela.includes('92,75'),
    folhasTela.join('|'),
  );

  // -------------------------------------------------------------------------
  // 4. Filtro por data
  // -------------------------------------------------------------------------
  const campoData = acharPorProp(arv, 'text-input', 'placeholder', 'DD/MM/AAAA');
  assert.ok(campoData, 'campo de data não encontrado');
  await digitar(campoData, '01/01/2000');
  arv = arvore(raiz);
  const botaoFiltrar = achar(arv, 'pressable', 'Filtrar');
  assert.ok(botaoFiltrar, 'botão Filtrar não encontrado');
  await apertar(botaoFiltrar);
  arv = arvore(raiz);
  conferir(
    '4. data sem lançamentos mostra estado vazio',
    textoContinuo(arv).includes('Nenhuma entrada em DESOSSA nesta data'),
    textoContinuo(arv).slice(0, 300),
  );

  // Volta para hoje pelo atalho.
  const botaoHoje = achar(arv, 'pressable', 'Hoje');
  assert.ok(botaoHoje, 'botão Hoje não encontrado');
  await apertar(botaoHoje);
  arv = arvore(raiz);
  conferir(
    '4b. atalho "Hoje" traz o relatório do dia de volta',
    textoContinuo(arv).includes('87,75'),
    textoContinuo(arv).slice(0, 300),
  );

  // Ontem: existe 1 lançamento (9 pc / 99,00 kg) e o de hoje não aparece.
  const botaoOntem = achar(arv, 'pressable', 'Ontem');
  assert.ok(botaoOntem, 'botão Ontem não encontrado');
  await apertar(botaoOntem);
  arv = arvore(raiz);
  const textoOntem = textoContinuo(arv);
  conferir(
    '4c. atalho "Ontem" filtra o relatório do dia anterior',
    textoOntem.includes('99,00') && !textoOntem.includes('87,75'),
    textoOntem.slice(0, 300),
  );

  // Data digitada inválida é recusada com mensagem de erro.
  const campoDataDepois = acharPorProp(arv, 'text-input', 'placeholder', 'DD/MM/AAAA');
  await digitar(campoDataDepois, '31/13/2026');
  arv = arvore(raiz);
  const botaoFiltrarDepois = achar(arv, 'pressable', 'Filtrar');
  assert.ok(botaoFiltrarDepois, 'botão Filtrar não encontrado');
  await apertar(botaoFiltrarDepois);
  arv = arvore(raiz);
  conferir(
    '4d. data inválida é recusada com mensagem de erro',
    textoContinuo(arv).includes('Data inválida'),
    textoContinuo(arv).slice(0, 300),
  );

  // -------------------------------------------------------------------------
  // 5. Home: botão "Produção" abre a nova tela
  // -------------------------------------------------------------------------
  const telasVisitadas: string[] = [];
  let raizHome: any;
  await act(async () => {
    raizHome = TestRenderer.create(
      React.createElement(HomeScreen, {
        mudarTela: (tela: string) => telasVisitadas.push(tela),
        iniciarPesagem: () => undefined,
        autoBalanca: false,
        autoScanner: false,
        versaoBanco: 0,
      }),
    );
  });
  const arvHome = arvore(raizHome);
  const botaoProducao = achar(arvHome, 'pressable', 'PRODUÇÃO') ?? achar(arvHome, 'pressable', 'Produção');
  conferir('5. home mostra o botão Produção', botaoProducao !== null);
  if (botaoProducao) {
    apertar(botaoProducao);
    conferir(
      '5b. botão Produção navega para relatorio-producao',
      telasVisitadas.includes('relatorio-producao'),
      telasVisitadas.join(','),
    );
  }
  const botoes = coletar(arvHome, 'pressable').filter((p) =>
    textosDe(p).some((t) => t.toUpperCase().includes('PRODUÇÃO')),
  );
  conferir('5c. existe exatamente um botão Produção', botoes.length === 1, `n=${botoes.length}`);
  act(() => {
    raizHome.unmount();
  });
} finally {
  if (raiz) {
    act(() => {
      raiz.unmount();
    });
  }
  fecharDatabase();
  fs.rmSync(diretorioBanco, { recursive: true, force: true });
}

console.log(`\n${passou}/${passou + falhas.length} verificações passaram`);
if (falhas.length > 0) {
  console.error(`\nFalhas:\n${falhas.map((f) => `  - ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(
  'Relatório de Produção validado em runtime: ordem crescente, totais por produto, total geral, filtro por data e botão da home OK.',
);
process.exit(0);
