/**
 * Relatório de estoque local (mobile-only).
 *
 * O cálculo parte SEMPRE do último sincronismo: o saldo inicial de cada
 * produto é o ESTOQUE_ATUAL do espelho C000100 (o que o ERP baixou na última
 * sincronização). A partir dele o app aplica APENAS os movimentos gravados
 * neste aparelho:
 *
 *   estoque = inicial − saída + entrada
 *
 * - inicial  → C000100.ESTOQUE_ATUAL (saldo do último sincronismo)
 * - saída    → soma de QTDEKG dos embarques (EMBARQUE + EMBARQUECX)
 * - entrada  → soma de QTDEKG da produção (DESOSSA + MIÚDOS)
 *
 * Regras de negócio:
 * - O backend já filtra por USA_BALANCA = 1 no sincronismo
 * - Apenas produtos com saldo ou movimentos aparecem no relatório
 *
 * Como o saldo inicial é o do último sincronismo, os movimentos locais que já
 * foram enviados ao ERP não são descontados de novo — o relatório é uma
 * fotografia do estoque local, não do estoque oficial do ERP.
 *
 * Este módulo é mobile-only (não existe no protótipo web), por isso não faz
 * parte da lista verbatim de scripts/conferir-paridade.cjs.
 */

import { getAll } from '../database';

/** Uma linha do relatório: um produto e o seu saldo calculado. */
export interface LinhaRelatorioEstoque {
  /** Código do produto como aparece no ERP (com zeros à esquerda). */
  codigoProduto: string;
  /** Nome do produto (espelho C000025), vazio quando não cadastrado. */
  nomeProduto: string;
  /** Saldo do último sincronismo (C000100.ESTOQUE_ATUAL). */
  inicial: number;
  /** Soma dos embarques locais (EMBARQUE + EMBARQUECX). */
  saida: number;
  /** Soma da produção local (DESOSSA + MIÚDOS). */
  entrada: number;
  /** inicial − saída + entrada. */
  estoque: number;
}

/** Totais do relatório (mesma fórmula, somando todas as linhas). */
export interface TotaisRelatorioEstoque {
  inicial: number;
  saida: number;
  entrada: number;
  estoque: number;
}

export interface RelatorioEstoque {
  linhas: LinhaRelatorioEstoque[];
  total: TotaisRelatorioEstoque;
}

/**
 * Chave de agrupamento de um código de produto: remove os zeros à esquerda
 * para que '000011' e '11' sejam o MESMO produto. Um código todo zero vira
 * '0'.
 */
export function chaveCodigoProduto(codigo: string | null | undefined): string {
  const bruto = String(codigo ?? '').trim();
  const semZeros = bruto.replace(/^0+/, '');
  return semZeros === '' ? '0' : semZeros;
}

/**
 * Carrega os nomes dos produtos (espelho C000025) em um Map:
 * chave normalizada → nome do produto.
 */
function carregarNomesProdutos(): Map<string, string> {
  const nomes = new Map<string, string>();
  const produtos = getAll<{ CODIGO: string | null; PRODUTO: string | null }>(
    'SELECT CODIGO, PRODUTO FROM C000025',
  );
  for (const produto of produtos) {
    const chave = chaveCodigoProduto(produto.CODIGO);
    if (!nomes.has(chave)) {
      nomes.set(chave, produto.PRODUTO ?? '');
    }
  }
  return nomes;
}

/**
 * Soma os QTDEKG de uma tabela de movimento, agrupando por código do produto.
 */
function somarMovimento(tabela: string): Map<string, number> {
  const totais = new Map<string, number>();
  const movimentos = getAll<{ CODIGOPRODUTO: string | null; QTDEKG: number | null }>(
    `SELECT CODIGOPRODUTO, QTDEKG FROM ${tabela} WHERE CODIGOPRODUTO IS NOT NULL`,
  );
  for (const movimento of movimentos) {
    const chave = chaveCodigoProduto(movimento.CODIGOPRODUTO);
    totais.set(chave, (totais.get(chave) ?? 0) + Number(movimento.QTDEKG ?? 0));
  }
  return totais;
}

/**
 * Monta o relatório de estoque local: todos os produtos com saldo em C000100
 * (o inicial vem do sincronismo). Os movimentos de saída (embarques) e
 * entrada (desossa/miúdos) são agregados por produto.
 *
 * O backend já filtra por USA_BALANCA = 1 no sincronismo, então o app usa
 * todos os dados recebidos de C000100 indiscriminadamente.
 *
 * Produtos são ordenados pelo código (comparação numérica, sem zeros à esquerda).
 */
export function montarRelatorioEstoque(): RelatorioEstoque {
  const mapa = new Map<string, LinhaRelatorioEstoque>();
  const nomes = carregarNomesProdutos();

  const garantir = (codigo: string | null | undefined): LinhaRelatorioEstoque => {
    const chave = chaveCodigoProduto(codigo);
    const existente = mapa.get(chave);
    if (existente) return existente;
    const nova: LinhaRelatorioEstoque = {
      codigoProduto: String(codigo ?? '').trim(),
      nomeProduto: '',
      inicial: 0,
      saida: 0,
      entrada: 0,
      estoque: 0,
    };
    mapa.set(chave, nova);
    return nova;
  };

  // 1) Inicial — saldo do último sincronismo (C000100.ESTOQUE_ATUAL)
  // O backend já filtra por USA_BALANCA = 1, então usamos tudo
  const saldos = getAll<{ CODPRODUTO: string; ESTOQUE_ATUAL: number | null }>(
    `SELECT CODPRODUTO, ESTOQUE_ATUAL FROM C000100`,
  );
  for (const saldo of saldos) {
    garantir(saldo.CODPRODUTO).inicial += Number(saldo.ESTOQUE_ATUAL ?? 0);
  }

  // 2) Saída — embarques locais (quartos + miúdos)
  for (const tabela of ['EMBARQUE', 'EMBARQUECX'] as const) {
    const totais = somarMovimento(tabela);
    for (const [chave, total] of totais) {
      garantir(chave).saida += total;
    }
  }

  // 3) Entrada — produção local (desossa + miúdos)
  for (const tabela of ['desossa', 'miudos'] as const) {
    const totais = somarMovimento(tabela);
    for (const [chave, total] of totais) {
      garantir(chave).entrada += total;
    }
  }

  // 4) Nome do produto + saldo calculado.
  const linhas: LinhaRelatorioEstoque[] = [];
  for (const [chave, linha] of mapa) {
    linha.nomeProduto = nomes.get(chave) ?? '';
    linha.estoque = linha.inicial - linha.saida + linha.entrada;
    linhas.push(linha);
  }

  // Ordena pelo código do produto (numérico, sem zeros à esquerda)
  linhas.sort((a, b) => {
    const numA = parseInt(a.codigoProduto || '0', 10);
    const numB = parseInt(b.codigoProduto || '0', 10);
    return numA - numB;
  });

  const total = linhas.reduce<TotaisRelatorioEstoque>(
    (acumulado, linha) => ({
      inicial: acumulado.inicial + linha.inicial,
      saida: acumulado.saida + linha.saida,
      entrada: acumulado.entrada + linha.entrada,
      estoque: acumulado.estoque + linha.estoque,
    }),
    { inicial: 0, saida: 0, entrada: 0, estoque: 0 },
  );

  return { linhas, total };
}