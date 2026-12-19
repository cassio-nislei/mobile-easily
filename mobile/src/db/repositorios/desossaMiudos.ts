/**
 * Repositório de lançamentos de desossa e miudos (tabelas DESOSSA e MIUDOS
 * — espelho do Firebird). As duas tabelas compartilham a mesma estrutura de
 * colunas; MIUDOS acrescenta CODCONTRATO. `criarRepositorioDesossaMiudos`
 * gera as operações para qualquer uma delas, recebendo o nome da tabela e
 * a entidade de outbox correspondente ('desossa' | 'miudos').
 *
 * CODIGO é INTEGER PRIMARY KEY: se for omitido/nulo no `salvar`, o banco
 * atribui automaticamente o próximo código sequencial (útil para lançamentos);
 * para atualizar um registro existente, informe o CODIGO.
 * `novoCodigo` devolve o próximo código caso o app precise dele antes de gravar.
 *
 * QTDEKG (REAL) chega como number; DATE (DATAEMISSAO/DATAATUAL) como
 * string ISO; TIME (HORA/HORAALTEROU) como string HH:MM:SS.
 * Nomes preservados exatamente como no Firebird.
 */

import { emTransacao, type RegistroUpsert, type ValorSQL, getAll, getOne, run, salvarUpsert } from '../database';
import { registrarOperacaoOutbox, removerOutboxPorSource } from './syncOutbox';
import type { EntidadeOutbox } from './syncOutbox';
import { scheduleFlush } from '../../utils/offlineQueue';

export interface DesossaMiudos {
  /** Código do lançamento. Omitido/nulo = o banco atribui o próximo. */
  CODIGO?: number | null;
  DATAATUAL?: string | null;
  DATAEMISSAO?: string | null;
  CODIGOPRODUTO?: string | null;
  TURNO?: number | null;
  QTDEPC?: number | null;
  QTDEKG?: number | null;
  QTDECX?: number | null;
  LANCAMENTO?: string | null;
  HORA?: string | null;
  GTINFRIGO?: string | null;
  USUARIO?: string | null;
  STATUS?: string | null;
  TIPO?: number | null;
  COD_PRODUTO?: number | null;
  MARCA?: string | null;
  LOTE?: string | null;
  ESTOQUE?: number | null;
  DATAALTEROU?: string | null;
  HORAALTEROU?: string | null;
  QTDEKG_ANT?: number | null;
  CODCONTRATO?: number | null;
  CONCILIADO?: number | null;
  UNITARIO?: number | null;
  VALOR?: number | null;
  UNIDNEG?: string | null;
}

/** Conjunto de operações de uma tabela desossa/miudos. */
export interface RepositorioDesossaMiudos {
  /** Total de lançamentos. */
  contar(): number;
  /** Próximo código sequencial (para informar CODIGO explicitamente). */
  novoCodigo(): number;
  /** Lista lançamentos do mais recente para o mais antigo (paginado). */
  listar(limite?: number, offset?: number): DesossaMiudos[];
  /** Lista os lançamentos de um dia de emissão. */
  listarPorData(dataEmissao: string, limite?: number, offset?: number): DesossaMiudos[];
  /** Busca pela chave primária CODIGO. */
  buscarPorCodigo(codigo: number): DesossaMiudos | null;
  /** Busca por CODIGOPRODUTO, GTINFRIGO, STATUS ou MARCA (termo parcial). */
  buscar(termo: string, limite?: number): DesossaMiudos[];
  /** Soma de QTDEKG — de todos ou de um dia (dataEmissao). */
  somarKg(filtro?: { dataEmissao?: string }): number;
  /** Grava (insere com código auto-atribuído, ou atualiza com CODIGO informado). */
  salvar(lancamento: DesossaMiudos): void;
  /** Exclui pela chave primária. Retorna true se existia. */
  excluir(codigo: number): boolean;
}

/**
 * Gera as operações de uma tabela desossa/miudos.
 * @param tabela Nome da tabela ('desossa' ou 'miudos').
 * @param entidade Outbox entity ('desossa' ou 'miudos').
 */
export function criarRepositorioDesossaMiudos(
  tabela: string,
  entidade: EntidadeOutbox,
): RepositorioDesossaMiudos {
  const buscarPorCodigo = (codigo: number): DesossaMiudos | null =>
    getOne<DesossaMiudos>(`SELECT * FROM ${tabela} WHERE CODIGO = ?`, [codigo]);

  return {
    contar() {
      return getOne<{ total: number }>(`SELECT COUNT(*) AS total FROM ${tabela}`)?.total ?? 0;
    },

    novoCodigo() {
      return (
        getOne<{ proximo: number }>(
          `SELECT COALESCE(MAX(CODIGO), 0) + 1 AS proximo FROM ${tabela}`,
        )?.proximo ?? 1
      );
    },

    listar(limite = 100, offset = 0) {
      return getAll<DesossaMiudos>(
        `SELECT * FROM ${tabela} ORDER BY DATAEMISSAO DESC, CODIGO DESC LIMIT ? OFFSET ?`,
        [limite, offset],
      );
    },

    listarPorData(dataEmissao: string, limite = 100, offset = 0) {
      return getAll<DesossaMiudos>(
        `SELECT * FROM ${tabela} WHERE DATAEMISSAO = ? ORDER BY CODIGO LIMIT ? OFFSET ?`,
        [dataEmissao, limite, offset],
      );
    },

    buscarPorCodigo,

    buscar(termo: string, limite = 50) {
      const padrao = `%${termo}%`;
      return getAll<DesossaMiudos>(
        `SELECT * FROM ${tabela}
         WHERE CODIGOPRODUTO LIKE ? OR GTINFRIGO LIKE ? OR STATUS LIKE ? OR MARCA LIKE ?
         ORDER BY DATAEMISSAO DESC, CODIGO DESC
         LIMIT ?`,
        [padrao, padrao, padrao, padrao, limite],
      );
    },

    somarKg(filtro: { dataEmissao?: string } = {}) {
      const condicoes: string[] = [];
      const parametros: ValorSQL[] = [];
      if (filtro.dataEmissao !== undefined) {
        condicoes.push('DATAEMISSAO = ?');
        parametros.push(filtro.dataEmissao);
      }
      const where = condicoes.length > 0 ? ` WHERE ${condicoes.join(' AND ')}` : '';
      return (
        getOne<{ total: number }>(
          `SELECT COALESCE(SUM(QTDEKG), 0) AS total FROM ${tabela}${where}`,
          parametros,
        )?.total ?? 0
      );
    },

    salvar(lancamento: DesossaMiudos) {
      salvarUpsert(tabela, ['CODIGO'], lancamento as unknown as RegistroUpsert);
    },

    excluir(codigo: number) {
      const existia = buscarPorCodigo(codigo) !== null;
      emTransacao(() => {
        run(`DELETE FROM ${tabela} WHERE CODIGO = ?`, [codigo]);
        if (existia) {
          removerOutboxPorSource(entidade, codigo);
        }
      });
      return existia;
    },
  };
}

// ---- DESOSSA ----

const repoDesossa = criarRepositorioDesossaMiudos('desossa', 'desossa');

/** Total de lançamentos de desossa. */
export const contarDesossa = repoDesossa.contar;
/** Próximo código sequencial de desossa. */
export const novoCodigoDesossa = repoDesossa.novoCodigo;
/** Lista lançamentos de desossa do mais recente para o mais antigo (paginado). */
export const listarDesossa = repoDesossa.listar;
/** Lista os lançamentos de desossa de um dia de emissão. */
export const listarDesossaPorData = repoDesossa.listarPorData;
/** Busca um lançamento de desossa pela chave primária CODIGO. */
export const buscarDesossaPorCodigo = repoDesossa.buscarPorCodigo;
/** Busca lançamentos de desossa por CODIGOPRODUTO, GTINFRIGO, STATUS ou MARCA. */
export const buscarDesossas = repoDesossa.buscar;
/** Soma de QTDEKG dos lançamentos de desossa (todos ou um dia). */
export const somarKgDesossa = repoDesossa.somarKg;
/** Grava (insere ou atualiza) um lançamento de desossa. */
export const salvarDesossa = repoDesossa.salvar;
/** Exclui um lançamento de desossa. Retorna true se existia. */
export const excluirDesossa = repoDesossa.excluir;

/**
 * Lista os lançamentos de desossa de um pedido (CODIGOPRODUTO como filtro parcial),
 * do mais recente para o mais antigo.
 */
export function listarDesossaPorNome(codigo: string, limite = 100): DesossaMiudos[] {
  return getAll<DesossaMiudos>(
    `SELECT * FROM desossa
     WHERE ltrim(CODIGOPRODUTO, '0') = ltrim(?, '0')
     ORDER BY DATAEMISSAO DESC, CODIGO DESC LIMIT ?`,
    [codigo, limite],
  );
}

/**
 * Lista os lançamentos de desossa cadastrados na data informada.
 *
 * REGRA DE NEGOCIO: a lista da tela de lançamento mostra somente o que foi
 * cadastrado na data atual — lançamentos de outras datas somem da lista.
 * A data de cadastro é DATAATUAL (gravada no mobile); DATAEMISSAO é usada
 * como fallback para os registros vindos do servidor (que grava a data no
 * momento da entrada).
 */
export function listarDesossaPorDataCadastro(dataCadastro: string, limite = 100): DesossaMiudos[] {
  return getAll<DesossaMiudos>(
    `SELECT * FROM desossa
     WHERE COALESCE(DATAATUAL, DATAEMISSAO) = ?
     ORDER BY CODIGO DESC LIMIT ?`,
    [dataCadastro, limite],
  );
}

/** Exclui um lançamento de desossa pelo GTINFRIGO. Retorna true se existia. */
export function excluirDesossaPorGtin(gtinFrigo: string): boolean {
  let existia = false;
  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM desossa WHERE GTINFRIGO = ?`,
      [gtinFrigo],
    );
    if (!existente) return;
    existia = true;
    run(`DELETE FROM desossa WHERE GTINFRIGO = ?`, [gtinFrigo]);
    removerOutboxPorSource('desossa', existente.CODIGO);
  });
  return existia;
}

/**
 * Dados para salvar um lançamento de desossa no mobile.
 */
export interface DadosLancamentoDesossa {
  codigoProduto: string;
  dataEmissao: string;
  /** Data de cadastro do lançamento (YYYY-MM-DD) — lista só mostra o do dia. */
  dataAtual?: string;
  qtde: number;
  pesoKg: number;
  gtinFrigo: string;
  codProdutoInt: number;
  /** Lote do lançamento (padrão "000000"). */
  lote?: string;
}

const LOTE_PADRAO = '000000';

/** Salva um lançamento de desossa com STATUS 'N' (pendente de sincronismo). */
export function salvarLancamentoDesossa(dados: DadosLancamentoDesossa): number {
  let codigoGerado = 0;

  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM desossa WHERE GTINFRIGO = ?`,
      [dados.gtinFrigo],
    );
    if (existente) {
      throw new Error('item já lançado favor verificar!');
    }

    const agora = new Date();
    const hora = agora.toTimeString().slice(0, 8); // HH:MM:SS
    const dataCadastro = dados.dataAtual ?? dados.dataEmissao;

    const lancamento: DesossaMiudos = {
      DATAATUAL: dataCadastro,
      DATAEMISSAO: dados.dataEmissao,
      CODIGOPRODUTO: dados.codigoProduto,
      TURNO: 1,
      QTDEPC: dados.qtde,
      QTDEKG: dados.pesoKg,
      QTDECX: 1,
      LANCAMENTO: 'M',
      HORA: hora,
      GTINFRIGO: dados.gtinFrigo,
      USUARIO: 'Usu',
      STATUS: 'N',
      TIPO: 1,
      COD_PRODUTO: dados.codProdutoInt,
      MARCA: '1',
      LOTE: dados.lote ?? LOTE_PADRAO,
      ESTOQUE: 0,
      DATAALTEROU: null,
      HORAALTEROU: null,
      QTDEKG_ANT: 0,
      CONCILIADO: 0,
      UNITARIO: 0,
      VALOR: 0,
      UNIDNEG: '000001',
    };

    salvarDesossa(lancamento);

    const gravado = getOne<DesossaMiudos>(
      `SELECT * FROM desossa WHERE GTINFRIGO = ?`,
      [dados.gtinFrigo],
    );
    if (!gravado?.CODIGO) {
      throw new Error('Lançamento gravado sem código local');
    }
    codigoGerado = gravado.CODIGO;

    registrarOperacaoOutbox({
      sourceCodigo: codigoGerado,
      entity: 'desossa',
      payload: gravado as Record<string, unknown>,
    });
    scheduleFlush();
  });

  return codigoGerado;
}

// ---- MIUDOS ----

const repoMiudos = criarRepositorioDesossaMiudos('miudos', 'miudos');

/** Total de lançamentos de miudos. */
export const contarMiudos = repoMiudos.contar;
/** Próximo código sequencial de miudos. */
export const novoCodigoMiudos = repoMiudos.novoCodigo;
/** Lista lançamentos de miudos do mais recente para o mais antigo (paginado). */
export const listarMiudos = repoMiudos.listar;
/** Lista os lançamentos de miudos de um dia de emissão. */
export const listarMiudosPorData = repoMiudos.listarPorData;
/** Busca um lançamento de miudos pela chave primária CODIGO. */
export const buscarMiudosPorCodigo = repoMiudos.buscarPorCodigo;
/** Busca lançamentos de miudos por CODIGOPRODUTO, GTINFRIGO, STATUS ou MARCA. */
export const buscarMiudos = repoMiudos.buscar;
/** Soma de QTDEKG dos lançamentos de miudos (todos ou um dia). */
export const somarKgMiudos = repoMiudos.somarKg;
/** Grava (insere ou atualiza) um lançamento de miudos. */
export const salvarMiudos = repoMiudos.salvar;
/** Exclui um lançamento de miudos. Retorna true se existia. */
export const excluirMiudos = repoMiudos.excluir;

/**
 * Lista os lançamentos de miudos de um pedido (CODIGOPRODUTO como filtro parcial),
 * do mais recente para o mais antigo.
 */
export function listarMiudosPorNome(codigo: string, limite = 100): DesossaMiudos[] {
  return getAll<DesossaMiudos>(
    `SELECT * FROM miudos
     WHERE ltrim(CODIGOPRODUTO, '0') = ltrim(?, '0')
     ORDER BY DATAEMISSAO DESC, CODIGO DESC LIMIT ?`,
    [codigo, limite],
  );
}

/**
 * Lista os lançamentos de miudos cadastrados na data informada.
 *
 * REGRA DE NEGOCIO: a lista da tela de lançamento mostra somente o que foi
 * cadastrado na data atual — lançamentos de outras datas somem da lista.
 * A data de cadastro é DATAATUAL (gravada no mobile); DATAEMISSAO é usada
 * como fallback para os registros vindos do servidor (que grava a data no
 * momento da entrada).
 */
export function listarMiudosPorDataCadastro(dataCadastro: string, limite = 100): DesossaMiudos[] {
  return getAll<DesossaMiudos>(
    `SELECT * FROM miudos
     WHERE COALESCE(DATAATUAL, DATAEMISSAO) = ?
     ORDER BY CODIGO DESC LIMIT ?`,
    [dataCadastro, limite],
  );
}

/** Exclui um lançamento de miudos pelo GTINFRIGO. Retorna true se existia. */
export function excluirMiudosPorGtin(gtinFrigo: string): boolean {
  let existia = false;
  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM miudos WHERE GTINFRIGO = ?`,
      [gtinFrigo],
    );
    if (!existente) return;
    existia = true;
    run(`DELETE FROM miudos WHERE GTINFRIGO = ?`, [gtinFrigo]);
    removerOutboxPorSource('miudos', existente.CODIGO);
  });
  return existia;
}

/**
 * Dados para salvar um lançamento de miudos no mobile.
 */
export interface DadosLancamentoMiudos {
  codigoProduto: string;
  dataEmissao: string;
  /** Data de cadastro do lançamento (YYYY-MM-DD) — lista só mostra o do dia. */
  dataAtual?: string;
  qtde: number;
  pesoKg: number;
  gtinFrigo: string;
  codProdutoInt: number;
  /** Lote do lançamento (padrão "000000"). */
  lote?: string;
  codContrato?: number | null;
}

/** Salva um lançamento de miudos com STATUS 'N' (pendente de sincronismo). */
export function salvarLancamentoMiudos(dados: DadosLancamentoMiudos): number {
  let codigoGerado = 0;

  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM miudos WHERE GTINFRIGO = ?`,
      [dados.gtinFrigo],
    );
    if (existente) {
      throw new Error('item já lançado favor verificar!');
    }

    const agora = new Date();
    const hora = agora.toTimeString().slice(0, 8); // HH:MM:SS
    const dataCadastro = dados.dataAtual ?? dados.dataEmissao;

    const lancamento: DesossaMiudos = {
      DATAATUAL: dataCadastro,
      DATAEMISSAO: dados.dataEmissao,
      CODIGOPRODUTO: dados.codigoProduto,
      TURNO: 1,
      QTDEPC: dados.qtde,
      QTDEKG: dados.pesoKg,
      QTDECX: 1,
      LANCAMENTO: 'M',
      HORA: hora,
      GTINFRIGO: dados.gtinFrigo,
      USUARIO: 'Usu',
      STATUS: 'N',
      TIPO: 1,
      COD_PRODUTO: dados.codProdutoInt,
      MARCA: '1',
      LOTE: dados.lote ?? LOTE_PADRAO,
      ESTOQUE: 0,
      DATAALTEROU: null,
      HORAALTEROU: null,
      QTDEKG_ANT: 0,
      CODCONTRATO: dados.codContrato ?? null,
      CONCILIADO: 0,
      UNITARIO: 0,
      VALOR: 0,
      UNIDNEG: '000001',
    };

    salvarMiudos(lancamento);

    const gravado = getOne<DesossaMiudos>(
      `SELECT * FROM miudos WHERE GTINFRIGO = ?`,
      [dados.gtinFrigo],
    );
    if (!gravado?.CODIGO) {
      throw new Error('Lançamento gravado sem código local');
    }
    codigoGerado = gravado.CODIGO;

    registrarOperacaoOutbox({
      sourceCodigo: codigoGerado,
      entity: 'miudos',
      payload: gravado as Record<string, unknown>,
    });
  });

  return codigoGerado;
}

// ---- RELATÓRIO DE PRODUÇÃO ----

/** Tabela de produção consultada pelo relatório. */
export type TabelaProducao = 'desossa' | 'miudos';

/** Uma linha do relatório: código do produto + quantidades consolidadas. */
export interface LinhaProducao {
  codigoProduto: string;
  nomeProduto: string;
  qtdePc: number;
  qtdeCx: number;
  qtdeKg: number;
}

/** Detalhe de um lançamento (uma linha do relatório de entradas). */
export interface DetalheProducao extends LinhaProducao {
  codigo: number;
  hora: string;
  gtinFrigo: string;
}

/** Resumo de produção de uma tabela em uma data. */
export interface ResumoTabelaProducao {
  tabela: TabelaProducao;
  detalhes: DetalheProducao[];
  totaisPorProduto: LinhaProducao[];
  totalGeral: LinhaProducao;
}

/**
 * Compara códigos de produto de forma numérica quando possível
 * ('2' antes de '11'), ignorando zeros à esquerda.
 */
export function compararCodigoProduto(a: string, b: string): number {
  const normalizadoA = a.replace(/^0+/, '') || '0';
  const normalizadoB = b.replace(/^0+/, '') || '0';
  if (normalizadoA === normalizadoB) return a.localeCompare(b, 'pt-BR');
  const valorA = Number(normalizadoA);
  const valorB = Number(normalizadoB);
  if (Number.isFinite(valorA) && Number.isFinite(valorB) && valorA !== valorB) {
    return valorA - valorB;
  }
  return normalizadoA.localeCompare(normalizadoB, 'pt-BR');
}

/**
 * Lista os lançamentos (entradas) de uma tabela de produção na data de
 * cadastro informada, ordenados de forma crescente pelo código do produto.
 *
 * O nome do produto vem do espelho local de produtos (C000025), com
 * comparação sem zeros à esquerda ('11' = '000011').
 */
export function listarDetalheProducao(
  tabela: TabelaProducao,
  dataCadastro: string,
): DetalheProducao[] {
  const linhas = getAll<{
    CODIGO: number;
    CODIGOPRODUTO: string | null;
    PRODUTO: string | null;
    CODPRODUTO: string | null;
    HORA: string | null;
    GTINFRIGO: string | null;
    QTDEPC: number | null;
    QTDECX: number | null;
    QTDEKG: number | null;
  }>(
    `SELECT d.CODIGO,
            d.CODIGOPRODUTO,
            d.HORA,
            d.GTINFRIGO,
            COALESCE(d.QTDEPC, 0) AS QTDEPC,
            COALESCE(d.QTDECX, 0) AS QTDECX,
            COALESCE(d.QTDEKG, 0) AS QTDEKG,
            p.CODIGO AS CODPRODUTO,
            p.PRODUTO AS PRODUTO
     FROM ${tabela} d
     LEFT JOIN C000025 p
       ON ltrim(p.CODIGO, '0') = ltrim(d.CODIGOPRODUTO, '0')
     WHERE COALESCE(d.DATAATUAL, d.DATAEMISSAO) = ?`,
    [dataCadastro],
  );

  return linhas
    .map((linha) => ({
      codigo: linha.CODIGO,
      codigoProduto: linha.CODPRODUTO ?? linha.CODIGOPRODUTO ?? '',
      nomeProduto: linha.PRODUTO ?? '',
      hora: linha.HORA ?? '',
      gtinFrigo: linha.GTINFRIGO ?? '',
      qtdePc: linha.QTDEPC ?? 0,
      qtdeCx: linha.QTDECX ?? 0,
      qtdeKg: linha.QTDEKG ?? 0,
    }))
    .sort((a, b) => compararCodigoProduto(a.codigoProduto, b.codigoProduto) || a.codigo - b.codigo);
}

/**
 * Consolida um detalhe de produção em totais por produto + total geral.
 */
export function resumirProducao(detalhes: DetalheProducao[]): {
  totaisPorProduto: LinhaProducao[];
  totalGeral: LinhaProducao;
} {
  const porProduto = new Map<string, LinhaProducao>();

  for (const item of detalhes) {
    const chave = item.codigoProduto;
    const atual = porProduto.get(chave) ?? {
      codigoProduto: chave,
      nomeProduto: item.nomeProduto,
      qtdePc: 0,
      qtdeCx: 0,
      qtdeKg: 0,
    };
    if (!atual.nomeProduto && item.nomeProduto) atual.nomeProduto = item.nomeProduto;
    atual.qtdePc += item.qtdePc;
    atual.qtdeCx += item.qtdeCx;
    atual.qtdeKg += item.qtdeKg;
    porProduto.set(chave, atual);
  }

  const totaisPorProduto = [...porProduto.values()].sort((a, b) =>
    compararCodigoProduto(a.codigoProduto, b.codigoProduto),
  );

  const totalGeral = totaisPorProduto.reduce<LinhaProducao>(
    (total, item) => ({
      codigoProduto: '',
      nomeProduto: '',
      qtdePc: total.qtdePc + item.qtdePc,
      qtdeCx: total.qtdeCx + item.qtdeCx,
      qtdeKg: total.qtdeKg + item.qtdeKg,
    }),
    { codigoProduto: '', nomeProduto: '', qtdePc: 0, qtdeCx: 0, qtdeKg: 0 },
  );

  return { totaisPorProduto, totalGeral };
}

/**
 * Relatório de produção de uma data: desossa e miúdos, com o detalhe dos
 * lançamentos, os totais por produto e o total geral de cada tabela.
 */
export function listarResumoProducao(dataCadastro: string): ResumoTabelaProducao[] {
  return (['desossa', 'miudos'] as TabelaProducao[]).map((tabela) => {
    const detalhes = listarDetalheProducao(tabela, dataCadastro);
    const { totaisPorProduto, totalGeral } = resumirProducao(detalhes);
    return { tabela, detalhes, totaisPorProduto, totalGeral };
  });
}

/**
 * Chave de identidade de um lançamento de produção.
 *
 * O GTINFRIGO é a etiqueta única da caixa (20 dígitos) — quando ele existe,
 * identifica o lançamento; sem ele, cai para o código do lançamento.
 */
export function chaveDetalheProducao(detalhe: Pick<DetalheProducao, 'gtinFrigo' | 'codigo'>): string {
  return detalhe.gtinFrigo.trim() ? `gtin:${detalhe.gtinFrigo.trim()}` : `codigo:${detalhe.codigo}`;
}

/**
 * Une o detalhe local (SQLite do aparelho) com o detalhe vindo do servidor
 * sem contar o mesmo lançamento duas vezes.
 *
 * O mesmo lançamento chega pelos dois caminhos depois da sincronização
 * (local → servidor), então a identidade é o GTINFRIGO; quando o GTIN
 * existe nos dois, o registro LOCAL prevails (é o mais recente do aparelho).
 * Lançamentos que só existem no servidor são acrescentados — assim o
 * relatório enxerga também o que foi lançado em outros aparelhos.
 */
export function mesclarDetalhesProducao(
  locais: DetalheProducao[],
  doServidor: DetalheProducao[],
): DetalheProducao[] {
  const merged = new Map<string, DetalheProducao>();

  for (const item of doServidor) {
    merged.set(chaveDetalheProducao(item), item);
  }
  for (const item of locais) {
    merged.set(chaveDetalheProducao(item), item);
  }

  return [...merged.values()].sort(
    (a, b) => compararCodigoProduto(a.codigoProduto, b.codigoProduto) || a.codigo - b.codigo,
  );
}

/**
 * Monta o relatório de produção de uma data juntando o banco local do
 * aparelho com os lançamentos do servidor (sem duplicar).
 */
export function montarResumoProducao(
  dataCadastro: string,
  doServidor: Partial<Record<TabelaProducao, DetalheProducao[]>> = {},
): ResumoTabelaProducao[] {
  return (['desossa', 'miudos'] as TabelaProducao[]).map((tabela) => {
    const detalhes = mesclarDetalhesProducao(
      listarDetalheProducao(tabela, dataCadastro),
      doServidor[tabela] ?? [],
    );
    const { totaisPorProduto, totalGeral } = resumirProducao(detalhes);
    return { tabela, detalhes, totaisPorProduto, totalGeral };
  });
}
