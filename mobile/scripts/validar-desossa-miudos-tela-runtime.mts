/**
 * Validação de runtime da TELA de lançamento de Desossa/Miúdos (componente
 * real) e do toggle de tabela nas Config. Gerais.
 *
 * Complementa validar-desossa-miudos-runtime.mts (que valida os repositórios):
 * aqui as telas reais são montadas no react-test-renderer e as interações são
 * disparadas como no aparelho (digitar produto, quantidade, peso, gravar).
 *
 * Regras verificadas:
 * 1. A tela abre SEM pedido selecionado e não exige um (entrada de produção).
 * 2. O cabeçalho mostra o código ddmmyy do dia e o cliente 000001.
 * 3. O código gravado é exatamente o digitado no campo "Código do Produto" e
 *    o campo PERMANECE preenchido depois de gravar.
 * 4. A lista mostra só os lançamentos da data atual.
 * 5. O toggle DESOSSA/MIÚDOS das Config. Gerais é salvo e a tela de
 *    lançamento grava na tabela escolhida — a tela NÃO tem toggle de tabela
 *    nem seção "Resumo dos lançamentos".
 *
 * Uso (na pasta mobile/):
 *   node --experimental-transform-types --import ./scripts/hooks-app.mjs scripts/validar-desossa-miudos-tela-runtime.mts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const diretorioBanco = path.join(os.tmpdir(), `easily-validacao-desossa-tela-${process.pid}`);
fs.rmSync(diretorioBanco, { recursive: true, force: true });
process.env.EASILY_SQLITE_DIR = diretorioBanco;

const { initDatabase, fecharDatabase } = await import('../src/db/database.ts');
const { default: AppProvider } = await import('../src/context/AppContext.tsx');
const { default: LancamentoDesossaMiudosScreen } = await import(
  '../src/components/LancamentoDesossaMiudosScreen.tsx'
);
const { default: ConfigGeralScreen } = await import('../src/components/ConfigGeralScreen.tsx');
const {
  CHAVES,
  obterValor,
  salvarConfigGeral,
  PADROES_GERAL,
  carregarTabelaLancamento,
} = await import('../src/db/repositorios/configuracoes.ts');
const {
  listarDesossaPorDataCadastro,
  listarMiudosPorDataCadastro,
  listarDesossa,
} = await import('../src/db/repositorios/desossaMiudos.ts');
const { formatarDDMMYY, obterDataLocalISO } = await import('../src/utils/datasProducao.ts');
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
    if ( encontrado) return encontrado;
  }
  return null;
}

function arvore(raiz: unknown): NoJson | null {
  return (raiz as { toJSON: () => NoJson | null }).toJSON();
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

await initDatabase();

const hojeISO = obterDataLocalISO();
const ddmmyy = formatarDDMMYY(hojeISO);

/** Monta a tela de lançamento dentro do AppProvider (o contexto é real). */
async function montarLancamento() {
  let raiz: any;
  await act(async () => {
    raiz = TestRenderer.create(
      React.createElement(
        AppProvider,
        null,
        React.createElement(LancamentoDesossaMiudosScreen, {
          // SEM pedido: a tela não pode exigir um.
          codigoFiltro: null,
          codClienteFiltro: null,
          dataFiltro: null,
          mudarTela: () => undefined,
        }),
      ),
    );
  });
  return raiz;
}

/** Digitação em um TextInput pelo placeholder (ou pela posição). */
function digitar(no: NoJson | null, valor: string): void {
  assert.ok(no?.props?.onChangeText, 'TextInput sem onChangeText');
  act(() => {
    (no!.props!.onChangeText as (v: string) => void)(valor);
  });
}

/**
 * Digitacao progressiva no campo "Peso (kg)": o campo recebe o texto
 * nativo completo (valor atual + digito), porque o handler compara o
 * comprimento do texto recebido com o valor exibido para saber se houve
 * digitacao ou backspace.
 */
function digitarPeso(no: NoJson | null, digito: string): void {
  assert.ok(no?.props?.onChangeText, 'TextInput de peso sem onChangeText');
  const atual = String(no?.props?.value ?? '');
  digitar(no, atual + digito);
}

/** Dispara o onPress de um Pressable. */
function apertar(no: NoJson | null): void {
  assert.ok(no?.props?.onPress, 'Pressable sem onPress');
  act(() => {
    (no!.props!.onPress as () => void)();
  });
}

/**
 * Coleta os nós de um tipo da árvore renderizada.
 * IMPORTANTE: os handlers capturam o estado do render em que foram criados —
 * depois de digitar, a árvore precisa ser lida de novo para pegar o onPress
 * que enxerga quantidade/peso já preenchidos.
 */
function coletar(no: NoJson | null, tipo: string): NoJson[] {
  const achados: NoJson[] = [];
  if (!no || typeof no !== 'object') return achados;
  if (no.type === tipo) achados.push(no);
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    achados.push(...coletar(filho, tipo));
  }
  return achados;
}

/** Texto contínuo da árvore (sem espaços artificiais entre nós). */
function textoContinuo(no: NoJson | null): string {
  return textosDe(no).join('');
}

/** O nó contém o elemento informado na sua subárvore? */
function contemNo(pai: NoJson, alvo: NoJson): boolean {
  if (pai === alvo) return true;
  for (const filho of Array.isArray(pai.children) ? pai.children : []) {
    if (filho && typeof filho === 'object' && contemNo(filho, alvo)) return true;
  }
  return false;
}

/**
 * O View mais interno que contém TODOS os elementos informados (o ancestral
 * comum mais próximo) — usado para verificar se dois campos estão na mesma
 * linha do flexbox.
 */
function viewQueContem(no: NoJson | null, alvos: NoJson[]): NoJson | null {
  if (!no || typeof no !== 'object') return null;
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    const encontrado = viewQueContem(filho, alvos);
    if (encontrado) return encontrado;
  }
  return alvos.length > 0 && alvos.every((a) => contemNo(no, a)) ? no : null;
}

/** O pai direto de um nó (para inspecionar o wrapper de um campo). */
function paiDe(no: NoJson | null, alvo: NoJson): NoJson | null {
  if (!no || typeof no !== 'object') return null;
  for (const filho of Array.isArray(no.children) ? no.children : []) {
    if (filho === alvo) return no;
    if (filho && typeof filho === 'object') {
      const encontrado = paiDe(filho, alvo);
      if (encontrado) return encontrado;
    }
  }
  return null;
}

/** Os 3 campos do formulário: código do produto, quantidade e peso. */
function camposDoFormulario(arv: NoJson | null) {
  const inputs = coletar(arv, 'text-input');
  const codigo = inputs.find((c) =>
    String(c.props?.placeholder ?? '').includes('código do produto'),
  );
  const resto = inputs.filter((c) => c !== codigo);
  return { codigo, quantidade: resto[resto.length - 2], peso: resto[resto.length - 1] };
}

console.log(`\n[tela desossa/miúdos] hoje=${hojeISO} ddmmyy=${ddmmyy}\n`);

let raiz: any;
try {
  raiz = await montarLancamento();
  let arv = arvore(raiz);

  // ---------- 1. abre sem pedido e não exige pedido ----------
  conferir(
    '1. tela abre sem pedido selecionado (sem exigir seleção)',
    arv !== null && !textoContinuo(arv).includes('Nenhum pedido selecionado'),
    'a tela pediu um pedido',
  );
  conferir(
    '1b. não exibe o aviso "Selecione um pedido completo antes de lançar"',
    !textoContinuo(arv).includes('Selecione um pedido completo'),
  );

  // ---------- 2. cabeçalho ddmmyy + 000001 ----------
  const textoTela = textoContinuo(arv);
  conferir('2. cabeçalho mostra o código ddmmyy do dia', textoTela.includes(ddmmyy), textoTela.slice(0, 200));
  conferir('2b. cabeçalho mostra o cliente 000001', textoTela.includes('000001'));
  conferir(
    '2c. o cabeçalho mostra o pedido ddmmyy (não um pedido do C000056)',
    /Código:\s*\d{6}/.test(textoTela.replace(/\s+/g, ' ')) &&
      !textoTela.includes('311026'),
    textoTela.slice(0, 200),
  );
  conferir(
    '2d. a tela NÃO exibe a seção "Resumo dos lançamentos"',
    !textoTela.includes('Resumo dos lançamentos'),
  );
  conferir(
    '2e. a tela NÃO exibe o toggle "Tabela de lançamento"',
    !textoTela.includes('Tabela de lançamento'),
  );

  // ---------- 2f. valores padrão e botão bloqueado ----------
  const camposIniciais = camposDoFormulario(arv);
  conferir(
    '2f. o campo "Qtde" abre com o valor padrão 1',
    String(camposIniciais.quantidade?.props?.value ?? '') === '1',
    `valor=${String(camposIniciais.quantidade?.props?.value)}`,
  );
  conferir(
    '2g. o campo "Peso (kg)" abre com o valor padrão 0,00',
    String(camposIniciais.peso?.props?.value ?? '') === '0,00',
    `valor=${String(camposIniciais.peso?.props?.value)}`,
  );
  const botaoInicial = achar(arv, 'pressable', 'PESAR');
  conferir(
    '2h. o botão PESAR começa desabilitado (peso 0,00)',
    botaoInicial?.props?.disabled === true,
    `disabled=${String(botaoInicial?.props?.disabled)}`,
  );
  conferir(
    '2i. o botão PESAR desabilitado usa o estilo cinza',
    String(botaoInicial?.props?.className ?? '').includes('bg-gray-400'),
    `className=${String(botaoInicial?.props?.className)}`,
  );

  // ---------- 3. grava sem pedido e mantém o código do produto ----------
  let campos = camposDoFormulario(arv);
  assert.ok(campos.codigo, 'campo "Código do Produto" não encontrado');
  // Código sem os zeros à esquerda: o nome do produto deve ser resolvido
  // (000010 -> 10), mas o que é GRAVADO é exatamente o que foi digitado.
  digitar(campos.codigo, '10');
  arv = arvore(raiz);
  conferir(
    '3a. produto sem zeros à esquerda é resolvido (10 -> 000010)',
    !textoContinuo(arv).includes('Produto não encontrado'),
    textoContinuo(arv).slice(0, 250),
  );
  digitar(camposDoFormulario(arvore(raiz)).codigo, '123456');

  // ---------- 3k. com o peso 0,00 o lançamento é bloqueado ----------
  const arvBloqueado = arvore(raiz);
  const botaoBloqueado = achar(arvBloqueado, 'pressable', 'PESAR');
  conferir(
    '3k. o botão PESAR está desabilitado enquanto o peso é 0,00',
    botaoBloqueado?.props?.disabled === true,
    `disabled=${String(botaoBloqueado?.props?.disabled)}`,
  );
  // Mesmo disparando o handler na mão, nada pode ser gravado.
  await act(async () => {
    (botaoBloqueado!.props!.onPress as () => void)();
  });
  conferir(
    '3l. acionar o PESAR com peso 0,00 NÃO grava lançamento',
    listarDesossaPorDataCadastro(hojeISO).length === 0,
    `gravados=${listarDesossaPorDataCadastro(hojeISO).length}`,
  );
  conferir(
    '3m. a tela informa "Peso deve ser maior que zero"',
    textoContinuo(arvore(raiz)).includes('Peso deve ser maior que zero'),
  );

  // A árvore precisa ser relida: o handler do botão precisa enxergar a
  // quantidade e o peso já digitados.
  campos = camposDoFormulario(arvore(raiz));
  digitar(campos.quantidade, '3');
  campos = camposDoFormulario(arvore(raiz));

  // ---------- 3n. digitação progressiva do peso ----------
  digitarPeso(campos.peso, '1');
  conferir(
    '3n1. peso "0,00" + 1 = "0,01"',
    String(camposDoFormulario(arvore(raiz)).peso?.props?.value ?? '') === '0,01',
    `valor=${String(camposDoFormulario(arvore(raiz)).peso?.props?.value)}`,
  );
  digitarPeso(camposDoFormulario(arvore(raiz)).peso, '5');
  conferir(
    '3n2. peso "0,01" + 5 = "0,15"',
    String(camposDoFormulario(arvore(raiz)).peso?.props?.value ?? '') === '0,15',
    `valor=${String(camposDoFormulario(arvore(raiz)).peso?.props?.value)}`,
  );
  digitarPeso(camposDoFormulario(arvore(raiz)).peso, '0');
  conferir(
    '3n3. peso "0,15" + 0 = "1,50"',
    String(camposDoFormulario(arvore(raiz)).peso?.props?.value ?? '') === '1,50',
    `valor=${String(camposDoFormulario(arvore(raiz)).peso?.props?.value)}`,
  );
  digitarPeso(camposDoFormulario(arvore(raiz)).peso, '2');
  conferir(
    '3n4. peso "1,50" + 2 = "15,02"',
    String(camposDoFormulario(arvore(raiz)).peso?.props?.value ?? '') === '15,02',
    `valor=${String(camposDoFormulario(arvore(raiz)).peso?.props?.value)}`,
  );

  // A árvore precisa ser lida UMA vez: cada chamada de arvore() devolve uma
  // nova instância e a comparação de ancestralidade usa identidade de nó.
  const arvBotao = arvore(raiz);
  const botaoGravar = achar(arvBotao, 'pressable', 'PESAR');
  assert.ok(botaoGravar?.props?.onPress, 'botão PESAR sem onPress');

  // ---------- 3e. botão PESAR: texto, largura e alinhamento ----------
  conferir(
    '3e. o botão de gravar tem o texto "PESAR" (não "+ Adicionar Registro")',
    !textoContinuo(arvBotao).includes('Adicionar Registro'),
  );
  conferir(
    '3f. o botão PESAR ocupa metade da largura original (37,5%)',
    String(botaoGravar?.props?.className ?? '').includes('w-[37.5%]'),
    `className=${String(botaoGravar?.props?.className)}`,
  );
  const linhaDoPeso = viewQueContem(arvBotao, [
    camposDoFormulario(arvBotao).peso,
    botaoGravar,
  ]);
  conferir(
    '3g. o botão PESAR está na mesma linha da entrada "Peso (kg)"',
    linhaDoPeso !== null && String(linhaDoPeso.props?.className ?? '').includes('flex-row'),
    `className=${String(linhaDoPeso?.props?.className)}`,
  );
  const camposBotao = camposDoFormulario(arvBotao);
  const wrapperQuantidade = paiDe(arvBotao, camposBotao.quantidade as NoJson);
  const wrapperPeso = paiDe(arvBotao, camposBotao.peso as NoJson);
  conferir(
    '3h. o rótulo "Quantidade" foi renomeado para "Qtde"',
    textoContinuo(arvBotao).includes('Qtde') &&
      !coletar(arvBotao, 'text').some((t) => textosDe(t).join('').trim() === 'Quantidade'),
  );
  conferir(
    '3i. a entrada "Qtde" tem metade da largura original (17%)',
    String(wrapperQuantidade?.props?.className ?? '').includes('w-[17%]'),
    `className=${String(wrapperQuantidade?.props?.className)}`,
  );
  conferir(
    '3j. a entrada "Peso (kg)" mantém a largura original (34%)',
    String(wrapperPeso?.props?.className ?? '').includes('w-[34%]'),
    `className=${String(wrapperPeso?.props?.className)}`,
  );
  conferir(
    '3o. o botão PESAR fica habilitado com quantidade e peso maiores que zero',
    botaoGravar?.props?.disabled === false,
    `disabled=${String(botaoGravar?.props?.disabled)}`,
  );
  await act(async () => {
    (botaoGravar!.props!.onPress as () => void)();
  });

  const gravados = listarDesossaPorDataCadastro(hojeISO);
  conferir('3. lançamento gravado sem pedido selecionado', gravados.length === 1, `gravados=${gravados.length}`);
  conferir(
    '3b. código gravado é exatamente o digitado no campo',
    gravados[0]?.CODIGOPRODUTO === '123456',
    `gravado=${gravados[0]?.CODIGOPRODUTO}`,
  );
  conferir(
    '3b2. a quantidade gravada é a digitada (3)',
    gravados[0]?.QTDEPC === 3,
    `qtde=${String(gravados[0]?.QTDEPC)}`,
  );
  conferir(
    '3b3. o peso gravado é o da digitação progressiva (15,02)',
    gravados[0]?.QTDEKG === 15.02,
    `peso=${String(gravados[0]?.QTDEKG)}`,
  );

  arv = arvore(raiz);
  const campoCodigoDepois = camposDoFormulario(arv).codigo;
  conferir(
    '3c. campo "Código do Produto" permanece preenchido após gravar',
    campoCodigoDepois?.props?.value === '123456',
    `valor=${String(campoCodigoDepois?.props?.value)}`,
  );
  conferir(
    '3d. a tela confirma a gravação',
    textoContinuo(arv).includes('Salvo com Sucesso'),
  );
  const camposDepois = camposDoFormulario(arv);
  conferir(
    '3p. após gravar, o campo "Qtde" volta ao valor padrão 1',
    String(camposDepois.quantidade?.props?.value ?? '') === '1',
    `valor=${String(camposDepois.quantidade?.props?.value)}`,
  );
  conferir(
    '3q. após gravar, o campo "Peso (kg)" volta ao valor padrão 0,00',
    String(camposDepois.peso?.props?.value ?? '') === '0,00',
    `valor=${String(camposDepois.peso?.props?.value)}`,
  );
  const botaoDepois = coletar(arv, 'pressable').find((p) =>
    String(p.props?.className ?? '').includes('w-[37.5%]'),
  );
  conferir(
    '3r. após gravar, o botão PESAR volta a ficar desabilitado',
    botaoDepois?.props?.disabled === true,
    `disabled=${String(botaoDepois?.props?.disabled)}`,
  );

  // ---------- 4. lista só mostra a data atual ----------
  const { salvarLancamentoDesossa } = await import('../src/db/repositorios/desossaMiudos.ts');
  const ontem = new Date();
  ontem.setDate(ontem.getDate() - 1);
  const ontemISO = obterDataLocalISO(ontem);
  salvarLancamentoDesossa({
    codigoProduto: '999999',
    dataEmissao: ontemISO,
    dataAtual: ontemISO,
    qtde: 1,
    pesoKg: 1,
    gtinFrigo: '9999990100010101260001',
    codProdutoInt: 999999,
  });
  conferir('4. registro de ontem continua no banco', listarDesossa().length === 2);
  conferir(
    '4b. registro de ontem NÃO aparece na lista do dia',
    listarDesossaPorDataCadastro(hojeISO).length === 1,
  );

  // ---------- 5. Config. Gerais: toggle persistido ----------
  let raizConfig: any;
  await act(async () => {
    raizConfig = TestRenderer.create(
      React.createElement(
        AppProvider,
        null,
        React.createElement(ConfigGeralScreen, {
          mudarTela: () => undefined,
          autoBalanca: true,
          autoScanner: true,
          onAutoBalancaChange: () => undefined,
          onAutoScannerChange: () => undefined,
          tabelaLancamento: 'desossa',
          onTabelaLancamentoChange: () => undefined,
        }),
      ),
    );
  });
  const arvConfig = arvore(raizConfig);
  const botaoMiudos = achar(arvConfig, 'pressable', 'Miúdos');
  conferir('5. toggle DESOSSA/MIÚDOS aparece nas Config. Gerais', botaoMiudos !== null);
  act(() => {
    raizConfig.unmount();
  });

  // Persistência real: salvar a config grava a chave e a tela de lançamento
  // abre na tabela escolhida.
  salvarConfigGeral({ ...PADROES_GERAL, tabelaLancamento: 'miudos' });
  conferir(
    '5b. tabela escolhida fica gravada nas Config. Gerais',
    obterValor(CHAVES.tabelaLancamento, 'desossa') === 'miudos',
  );
  conferir('5c. carregarTabelaLancamento devolve miudos', carregarTabelaLancamento() === 'miudos');

  act(() => {
    raiz.unmount();
  });
  raiz = null;

  const raizMiudos = await montarLancamento();
  const arvMiudos = arvore(raizMiudos);
  const textoMiudos = textoContinuo(arvMiudos);
  conferir(
    '5d. tela de lançamento NÃO exibe o toggle de tabela (usa só a Config. Geral)',
    !textoMiudos.includes('Tabela de lançamento'),
  );
  conferir(
    '5d2. tela de lançamento NÃO exibe o resumo dos lançamentos',
    !textoMiudos.includes('Resumo dos lançamentos'),
  );

  // Com a Config. Geral em MIÚDOS, a tela grava na tabela MIUDOS (a única
  // definida fora da tela).
  let camposMiudos = camposDoFormulario(arvore(raizMiudos));
  assert.ok(camposMiudos.codigo, 'campo "Código do Produto" não encontrado (miúdos)');
  digitar(camposMiudos.codigo, '10');
  camposMiudos = camposDoFormulario(arvore(raizMiudos));
  digitar(camposMiudos.quantidade, '2');
  camposMiudos = camposDoFormulario(arvore(raizMiudos));
  digitarPeso(camposMiudos.peso, '5');
  digitarPeso(camposDoFormulario(arvore(raizMiudos)).peso, '5');
  digitarPeso(camposDoFormulario(arvore(raizMiudos)).peso, '0');
  conferir(
    '5g. digitação progressiva do peso em MIÚDOS (5,5,0 -> 5,50)',
    String(camposDoFormulario(arvore(raizMiudos)).peso?.props?.value ?? '') === '5,50',
    `valor=${String(camposDoFormulario(arvore(raizMiudos)).peso?.props?.value)}`,
  );

  const botaoGravarMiudos = achar(arvore(raizMiudos), 'pressable', 'PESAR');
  assert.ok(botaoGravarMiudos?.props?.onPress, 'botão PESAR sem onPress (miúdos)');
  await act(async () => {
    (botaoGravarMiudos!.props!.onPress as () => void)();
  });

  conferir(
    '5e. lançamento gravado na tabela MIÚDOS (persistida nas Config. Gerais)',
    listarMiudosPorDataCadastro(hojeISO).length === 1,
    `miudos=${listarMiudosPorDataCadastro(hojeISO).length}`,
  );
  conferir(
    '5f. o lançamento NÃO foi gravado na tabela DESOSSA',
    listarDesossaPorDataCadastro(hojeISO).length === 1,
    `desossa=${listarDesossaPorDataCadastro(hojeISO).length}`,
  );

  act(() => {
    raizMiudos.unmount();
  });

  salvarConfigGeral({ ...PADROES_GERAL, tabelaLancamento: 'desossa' });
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
console.log('Tela de Desossa/Miúdos validada em runtime: sem pedido, ddmmyy/000001, código mantido, lista do dia, sem toggle/resumo e tabela persistida OK.');
process.exit(0);
