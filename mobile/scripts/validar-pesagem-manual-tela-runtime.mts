/**
 * Validação de runtime da TELA de Pesagem Manual (componente real).
 *
 * Complementa os scripts que validam os repositórios: aqui a tela real é
 * montada no react-test-renderer e as interações são disparadas como no
 * aparelho (digitar produto, quantidade, peso, gravar).
 *
 * A tela replica a tela irmã Desossa/Miúdos em layout, digitação, valores
 * padrão e regras básicas. Regras verificadas:
 * 1. Valores padrão: "Qtde" começa em 1 e "Peso (kg)" em "0,00".
 * 2. Layout: Qtde (17%), Peso (kg) (34%) e botão "PESAR" (37,5%) na MESMA
 *    linha; o antigo botão full-width "+ Adicionar Registro" não existe.
 * 3. O botão PESAR só habilita com quantidade E peso maiores que zero —
 *    inicia desabilitado (cinza) e o handler rejeita peso zero com
 *    "Peso deve ser maior que zero", sem gravar nada.
 * 4. Digitação progressiva por dígitos (a partir de "0,00"): 1 -> "0,01",
 *    5 -> "0,15", 0 -> "1,50", 2 -> "15,02"; cursor fixo no fim.
 * 5. O backspace desfaz o último dígito.
 * 6. Com quantidade e peso válidos o botão habilita e o lançamento é gravado
 *    na EMBARQUE com o valor final digitado (15,02 kg).
 * 7. Após gravar, Qtde volta a 1 e Peso (kg) volta a "0,00" (botão desabilita).
 * 8. O "Código do Produto" e o nome do produto NÃO são limpos ao gravar —
 *    permanecem para o usuário pesar de novo o mesmo produto; só o botão "X"
 *    (ou buscar/digitar outro produto) os altera.
 *
 * Uso (na pasta mobile/):
 *   node --experimental-transform-types --import ./scripts/hooks-app.mjs scripts/validar-pesagem-manual-tela-runtime.mts
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import React, { act } from 'react';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const diretorioBanco = path.join(os.tmpdir(), `easily-validacao-pesagem-manual-${process.pid}`);
fs.rmSync(diretorioBanco, { recursive: true, force: true });
process.env.EASILY_SQLITE_DIR = diretorioBanco;

const { initDatabase, fecharDatabase } = await import('../src/db/database.ts');
const { default: AppProvider } = await import('../src/context/AppContext.tsx');
const { default: PesagemManualScreen } = await import('../src/components/PesagemManualScreen.tsx');
const { listarEmbarquesPorNome } = await import('../src/db/repositorios/embarques.ts');
const { obterDataLocalISO } = await import('../src/utils/datasProducao.ts');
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
const CODIGO_PEDIDO = '123456';
const CODIGO_CLIENTE = '000001';
/**
 * Código de produto usado no teste. Não existe no seed local (o C000025 tem
 * 000010..000025 e o C000057 só tem o pedido 000029), então `buscarProduto()`
 * resolve o nome abaixo.
 */
const CODIGO_PRODUTO = '123456';
const NOME_PRODUTO = 'Produto não encontrado';

/** Monta a tela de pesagem manual dentro do AppProvider (o contexto é real). */
async function montarPesagem() {
  let raiz: any;
  await act(async () => {
    raiz = TestRenderer.create(
      React.createElement(
        AppProvider,
        null,
        React.createElement(PesagemManualScreen, {
          codigoFiltro: CODIGO_PEDIDO,
          codClienteFiltro: CODIGO_CLIENTE,
          dataFiltro: hojeISO,
          mudarTela: () => undefined,
        }),
      ),
    );
  });
  return raiz;
}

/** Digitação em um TextInput. */
function digitar(no: NoJson | null, valor: string): void {
  assert.ok(no?.props?.onChangeText, 'TextInput sem onChangeText');
  act(() => {
    (no!.props!.onChangeText as (v: string) => void)(valor);
  });
}

/**
 * Digitação progressiva no campo "Peso (kg)": o campo recebe o texto
 * nativo completo (valor atual + dígito), porque o handler compara o
 * comprimento do texto recebido com o valor exibido para saber se houve
 * digitação ou backspace.
 */
function digitarPeso(no: NoJson | null, digito: string): void {
  assert.ok(no?.props?.onChangeText, 'TextInput de peso sem onChangeText');
  const atual = String(no?.props?.value ?? '');
  digitar(no, atual + digito);
}

/** Backspace: o texto nativo chega encurtado. */
function apagarPeso(no: NoJson | null): void {
  assert.ok(no?.props?.onChangeText, 'TextInput de peso sem onChangeText');
  const atual = String(no?.props?.value ?? '');
  digitar(no, atual.slice(0, -1));
}

/** Dispara o onPress de um Pressable. */
function apertar(no: NoJson | null): void {
  assert.ok(no?.props?.onPress, 'Pressable sem onPress');
  act(() => {
    (no!.props!.onPress as () => void)();
  });
}

/** Coleta os nós de um tipo da árvore renderizada. */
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

/**
 * O botão de gravar — o rótulo vira "✓ Salvo com Sucesso" logo após gravar.
 * O botão "+ Adicionar Registro" foi removido da tela.
 */
function botaoPesar(arv: NoJson | null): NoJson | null {
  return achar(arv, 'pressable', 'PESAR') ?? achar(arv, 'pressable', 'Salvo com Sucesso');
}

/**
 * Os campos do formulário: código do produto, quantidade e peso.
 * O input de busca do dropdown ("Buscar por nome ou código...") é ignorado.
 */
function camposDoFormulario(arv: NoJson | null) {
  const inputs = coletar(arv, 'text-input').filter(
    (c) => !String(c.props?.placeholder ?? '').includes('Buscar por nome'),
  );
  const codigo = inputs.find((c) =>
    String(c.props?.placeholder ?? '').includes('código do produto'),
  );
  const resto = inputs.filter((c) => c !== codigo);
  return { codigo, quantidade: resto[0], peso: resto[1] };
}

/**
 * O botão "X" que limpa o código do produto — o Pressable que contém o
 * ícone "times" (o stub de vetor-icons renderiza <icone name="times" />).
 * É o único ícone "times" da tela.
 */
function botaoLimparCodigo(arv: NoJson | null): NoJson | null {
  const icone = coletar(arv, 'icone').find((i) => i.props?.name === 'times');
  return icone ? paiDe(arv, icone) : null;
}

/**
 * O nome do produto exibido logo abaixo do campo de código.
 * Não usa textoContinuo() porque o mesmo nome também aparece no resumo
 * ("última leitura") e na lista de pesagens — e ali ele sobrevive à limpeza.
 */
function nomeDoProdutoNoFormulario(arv: NoJson | null): string | null {
  const no = coletar(arv, 'text').find((t) =>
    String(t.props?.className ?? '').includes('text-xs mt-1 text-gray-600'),
  );
  return no ? textosDe(no).join('').trim() : null;
}

console.log(`\n[tela pesagem manual] hoje=${hojeISO} pedido=${CODIGO_PEDIDO}\n`);

let raiz: any;
try {
  raiz = await montarPesagem();
  let arv = arvore(raiz);

  // ---------------------------------------------------------------
  // 1. Estado inicial: valores padrão (Qtde = 1, Peso = "0,00")
  // ---------------------------------------------------------------
  let campos = camposDoFormulario(arv);
  assert.ok(campos.peso, 'campo de peso não encontrado');
  assert.ok(campos.quantidade, 'campo de quantidade não encontrado');
  assert.ok(campos.codigo, 'campo de código do produto não encontrado');

  conferir('1a. "Peso (kg)" começa com o valor padrão "0,00"', campos.peso.props?.value === '0,00', String(campos.peso.props?.value));
  conferir('1b. "Qtde" começa com o valor padrão 1', campos.quantidade.props?.value === '1', String(campos.quantidade.props?.value));
  conferir(
    '1c. "Qtde" usa selectTextOnFocus (digitação substitui o padrão)',
    campos.quantidade.props?.selectTextOnFocus === true,
    `selectTextOnFocus=${String(campos.quantidade.props?.selectTextOnFocus)}`,
  );

  // ---------------------------------------------------------------
  // 2. Layout: Qtde + Peso + botão PESAR na mesma linha
  // ---------------------------------------------------------------
  const botaoInicial = botaoPesar(arv);
  assert.ok(botaoInicial?.props?.onPress, 'botão "PESAR" sem onPress');
  conferir(
    '2a. o botão de gravar tem o texto "PESAR" (não "+ Adicionar Registro")',
    !textoContinuo(arv).includes('Adicionar Registro'),
  );
  conferir(
    '2b. o botão PESAR ocupa metade da largura original (37,5%)',
    String(botaoInicial?.props?.className ?? '').includes('w-[37.5%]'),
    `className=${String(botaoInicial?.props?.className)}`,
  );
  const linhaDoPeso = viewQueContem(arv, [campos.peso as NoJson, botaoInicial]);
  conferir(
    '2c. o botão PESAR está na mesma linha da entrada "Peso (kg)"',
    linhaDoPeso !== null && String(linhaDoPeso.props?.className ?? '').includes('flex-row'),
    `className=${String(linhaDoPeso?.props?.className)}`,
  );
  const wrapperQuantidade = paiDe(arv, campos.quantidade as NoJson);
  const wrapperPeso = paiDe(arv, campos.peso as NoJson);
  conferir(
    '2d. o rótulo "Quantidade" foi renomeado para "Qtde"',
    textoContinuo(arv).includes('Qtde') &&
      !coletar(arv, 'text').some((t) => textosDe(t).join('').trim() === 'Quantidade'),
  );
  conferir(
    '2e. a entrada "Qtde" tem metade da largura original (17%)',
    String(wrapperQuantidade?.props?.className ?? '').includes('w-[17%]'),
    `className=${String(wrapperQuantidade?.props?.className)}`,
  );
  conferir(
    '2f. a entrada "Peso (kg)" mantém a largura original (34%)',
    String(wrapperPeso?.props?.className ?? '').includes('w-[34%]'),
    `className=${String(wrapperPeso?.props?.className)}`,
  );

  // ---------------------------------------------------------------
  // 3. Botão desabilitado (cinza) enquanto o peso é zero
  // ---------------------------------------------------------------
  conferir(
    '3a. o botão PESAR inicia desabilitado (peso 0,00)',
    botaoInicial?.props?.disabled === true,
    `disabled=${String(botaoInicial?.props?.disabled)}`,
  );
  conferir(
    '3b. o botão desabilitado usa o estilo cinza (bg-gray-400)',
    String(botaoInicial?.props?.className ?? '').includes('bg-gray-400'),
    `className=${String(botaoInicial?.props?.className)}`,
  );

  // ---------------------------------------------------------------
  // 4. Guarda interna: peso <= 0 é rejeitado sem gravar
  // ---------------------------------------------------------------
  digitar(campos.codigo, CODIGO_PRODUTO);
  arv = arvore(raiz);
  const botaoGuarda = botaoPesar(arv);
  apertar(botaoGuarda);
  arv = arvore(raiz);

  conferir(
    '4a. peso zero é rejeitado com "Peso deve ser maior que zero"',
    textoContinuo(arv).includes('Peso deve ser maior que zero'),
  );
  conferir(
    '4b. nada foi gravado com peso zero',
    listarEmbarquesPorNome(CODIGO_PEDIDO).length === 0,
    `registros=${listarEmbarquesPorNome(CODIGO_PEDIDO).length}`,
  );

  // ---------------------------------------------------------------
  // 5. Digitação progressiva: 1 -> 0,01 -> 0,15 -> 1,50 -> 15,02
  // ---------------------------------------------------------------
  campos = camposDoFormulario(arv);
  digitarPeso(campos.peso, '1');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir('5a. dígito 1 -> "0,01"', campos.peso.props?.value === '0,01', String(campos.peso.props?.value));

  digitarPeso(campos.peso, '5');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir('5b. dígito 5 -> "0,15"', campos.peso.props?.value === '0,15', String(campos.peso.props?.value));

  digitarPeso(campos.peso, '0');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir('5c. dígito 0 -> "1,50"', campos.peso.props?.value === '1,50', String(campos.peso.props?.value));

  digitarPeso(campos.peso, '2');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir('5d. dígito 2 -> "15,02"', campos.peso.props?.value === '15,02', String(campos.peso.props?.value));

  const selecao = campos.peso.props?.selection as
    | { start: number; end: number }
    | undefined;
  conferir(
    '5e. cursor fixo no fim do campo',
    selecao?.start === 5 && selecao?.end === 5,
    JSON.stringify(selecao),
  );

  // ---------------------------------------------------------------
  // 6. Backspace desfaz o último dígito
  // ---------------------------------------------------------------
  apagarPeso(campos.peso);
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir('6a. backspace -> "1,50"', campos.peso.props?.value === '1,50', String(campos.peso.props?.value));

  apagarPeso(campos.peso);
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir('6b. backspace -> "0,15"', campos.peso.props?.value === '0,15', String(campos.peso.props?.value));

  // refaz o peso final esperado
  digitarPeso(campos.peso, '0');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  digitarPeso(campos.peso, '2');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir('6c. peso refeito -> "15,02"', campos.peso.props?.value === '15,02', String(campos.peso.props?.value));

  // ---------------------------------------------------------------
  // 7. Com peso válido o botão habilita e o lançamento é gravado
  // ---------------------------------------------------------------
  digitar(campos.quantidade, '3');
  arv = arvore(raiz);
  const botaoValido = botaoPesar(arv);
  conferir(
    '7a. com quantidade e peso maiores que zero o botão habilita',
    botaoValido?.props?.disabled === false,
    `disabled=${String(botaoValido?.props?.disabled)}`,
  );
  conferir(
    '7b. o botão habilitado usa o estilo azul (bg-[#1F3B56])',
    String(botaoValido?.props?.className ?? '').includes('bg-[#1F3B56]'),
    `className=${String(botaoValido?.props?.className)}`,
  );

  await act(async () => {
    (botaoValido!.props!.onPress as () => void)();
  });
  arv = arvore(raiz);

  const registros = listarEmbarquesPorNome(CODIGO_PEDIDO);
  conferir('7c. um registro gravado na EMBARQUE', registros.length === 1, `registros=${registros.length}`);
  conferir(
    '7d. peso gravado = 15,02 kg',
    Math.abs((registros[0]?.QTDEKG ?? 0) - 15.02) < 0.0001,
    `peso=${registros[0]?.QTDEKG}`,
  );
  conferir(
    '7e. quantidade gravada = 3',
    (registros[0]?.QTDEPC ?? 0) === 3,
    `qtde=${registros[0]?.QTDEPC}`,
  );
  conferir(
    '7f. a lista da tela mostra "15,02 kg"',
    textoContinuo(arv).includes('15,02 kg'),
  );
  conferir(
    '7g. a tela confirma a gravação',
    textoContinuo(arv).includes('Salvo com Sucesso'),
  );

  // ---------------------------------------------------------------
  // 8. Após gravar, os campos voltam aos valores padrão
  // ---------------------------------------------------------------
  campos = camposDoFormulario(arv);
  conferir('8a. "Peso (kg)" volta ao padrão "0,00"', campos.peso.props?.value === '0,00', String(campos.peso.props?.value));
  conferir('8b. "Qtde" volta ao padrão 1', campos.quantidade.props?.value === '1', String(campos.quantidade.props?.value));
  const botaoDepois = botaoPesar(arv);
  conferir(
    '8c. após gravar, o botão PESAR volta a ficar desabilitado',
    botaoDepois?.props?.disabled === true,
    `disabled=${String(botaoDepois?.props?.disabled)}`,
  );

  // ---------------------------------------------------------------
  // 9. O "Código do Produto" NÃO é limpo ao gravar
  // ---------------------------------------------------------------
  campos = camposDoFormulario(arv);
  conferir(
    '9a. após gravar, o campo "Código do Produto" mantém o código digitado',
    campos.codigo.props?.value === CODIGO_PRODUTO,
    `valor=${String(campos.codigo.props?.value)}`,
  );
  conferir(
    '9b. após gravar, o nome do produto continua exibido no formulário',
    nomeDoProdutoNoFormulario(arv) === NOME_PRODUTO,
    `nome=${String(nomeDoProdutoNoFormulario(arv))}`,
  );

  // O botão fica travado por 1,5 s exibindo "Salvo com Sucesso" — como no aparelho.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1600));
  });
  arv = arvore(raiz);

  // Pesar de novo o MESMO produto, sem redigitar o código
  campos = camposDoFormulario(arv);
  digitarPeso(campos.peso, '1');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  digitarPeso(campos.peso, '0');
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  const botaoSegunda = botaoPesar(arv);
  conferir(
    '9c. o botão PESAR habilita de novo com um novo peso digitado',
    botaoSegunda?.props?.disabled === false,
    `disabled=${String(botaoSegunda?.props?.disabled)}`,
  );
  await act(async () => {
    (botaoSegunda!.props!.onPress as () => void)();
  });
  arv = arvore(raiz);

  const registrosApos = listarEmbarquesPorNome(CODIGO_PEDIDO);
  conferir(
    '9d. a segunda pesagem gravou um novo registro',
    registrosApos.length === 2,
    `registros=${registrosApos.length}`,
  );
  conferir(
    '9e. os dois registros são do mesmo produto (código reaproveitado)',
    registrosApos.every((r) => r.CODIGOPRODUTO === CODIGO_PRODUTO),
    JSON.stringify(registrosApos.map((r) => r.CODIGOPRODUTO)),
  );

  // O botão "X" limpa o código — ação explícita do usuário
  const botaoX = botaoLimparCodigo(arv);
  assert.ok(botaoX?.props?.onPress, 'botão "X" de limpar código não encontrado');
  apertar(botaoX);
  arv = arvore(raiz);
  campos = camposDoFormulario(arv);
  conferir(
    '9f. o botão "X" limpa o código do produto',
    campos.codigo.props?.value === '',
    `valor=${String(campos.codigo.props?.value)}`,
  );
  conferir(
    '9g. o botão "X" limpa o nome do produto',
    nomeDoProdutoNoFormulario(arv) === null,
    `nome=${String(nomeDoProdutoNoFormulario(arv))}`,
  );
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
console.log('Tela de Pesagem Manual validada em runtime: padrões (Qtde 1 / Peso 0,00), layout em linha (17% / 34% / 37,5%), botão PESAR com guarda de peso, digitação progressiva (0,01 / 0,15 / 1,50 / 15,02), backspace, gravação e reset OK, código do produto persistente ao gravar (só o "X" limpa) OK.');
process.exit(0);
