/**
 * Repositório de expedições (tabelas EMBARQUE — quartos bovino — e
 * EMBARQUECX — miúdos — espelho do ERP). As duas tabelas têm estrutura
 * idêntica (27 colunas); `criarRepositorioEmbarque` gera as operações
 * para qualquer uma delas. Exclusões e demais regras são as mesmas.
 *
 * CODIGO é INTEGER PRIMARY KEY: se for omitido/nulo no `salvarEmbarque` /
 * `salvarEmbarqueCx`, o banco atribui automaticamente o próximo código
 * sequencial (útil para lançamentos); para atualizar um registro
 * existente, informe o CODIGO. `novoCodigoEmbarque` / `novoCodigoEmbarqueCx`
 * devolvem o próximo código caso o app precise dele antes de gravar.
 *
 * QTDEKG (FLOAT) chega como number; DATE (DATAEMISSAO/DATAVENCIMETO) como
 * string ISO; HORA (TIME) como string HH:MM:SS. Grafia original do ERP
 * preservada: DATAVENCIMETO.
 */

import {
  emTransacao,
  type RegistroUpsert,
  type ValorSQL,
  getAll,
  getOne,
  run,
  salvarUpsert,
} from '../database';
import { registrarOperacaoOutbox, removerOutboxPorSource } from './syncOutbox';
import { agendarFlushOutbox } from '../../utils/offlineQueue';
import { PADROES_EMBARQUE_ERP } from './erpDefaults';

export interface Embarque {
  /** Código do lançamento. Omitido/nulo = o banco atribui o próximo. */
  CODIGO?: number | null;
  CODPEDIDO?: string | null;
  ROMANEIO?: string | null;
  PLACA?: string | null;
  DATAEMISSAO?: string | null;
  DATAVENCIMETO?: string | null;
  CODIGOPRODUTO?: string | null;
  CODIGOCLIENTE?: string | null;
  QTDEPC?: number | null;
  QTDECX?: number | null;
  QTDEKG?: number | null;
  TIPOLANCAMENTO?: string | null;
  GTINFRIGO?: string | null;
  CONSILIA?: string | null;
  ALPHA?: string | null;
  USUARIO?: string | null;
  STATUS?: string | null;
  HORA?: string | null;
  CODEMPRESA?: number | null;
  SETOR?: number | null;
  TIPO?: string | null;
  COD_PRODUTO?: number | null;
  VALOR?: number | null;
  RASTREIA?: string | null;
  FLAG?: number | null;
  MARCA?: string | null;
  UNIDNEG?: string | null;
}

/** Conjunto de operações de uma tabela de expedição. */
export interface RepositorioEmbarque {
  /** Total de lançamentos. */
  contar(): number;
  /** Próximo código sequencial (para informar CODIGO explicitamente). */
  novoCodigo(): number;
  /** Lista lançamentos do mais recente para o mais antigo (paginado). */
  listar(limite?: number, offset?: number): Embarque[];
  /** Lista os lançamentos de um dia de emissão. */
  listarPorData(dataEmissao: string, limite?: number, offset?: number): Embarque[];
  /** Busca pela chave primária CODIGO. */
  buscarPorCodigo(codigo: number): Embarque | null;
  /** Busca por ROMANEIO, PLACA, CODPEDIDO ou CODIGOCLIENTE (termo parcial). */
  buscar(termo: string, limite?: number): Embarque[];
  /** Soma de QTDEKG — de todos, de um dia (dataEmissao) ou de um romaneio. */
  somarKg(filtro?: { dataEmissao?: string; romaneio?: string }): number;
  /** Grava (insere com código auto-atribuído, ou atualiza com CODIGO informado). */
  salvar(embarque: Embarque): void;
  /** Exclui pela chave primária. Retorna true se existia. */
  excluir(codigo: number): boolean;
}

/**
 * Gera as operações de uma tabela de expedição (EMBARQUE, EMBARQUECX...),
 * que compartilham a mesma estrutura de 27 colunas.
 */
export function criarRepositorioEmbarque(tabela: string): RepositorioEmbarque {
  const buscarPorCodigo = (codigo: number): Embarque | null =>
    getOne<Embarque>(`SELECT * FROM ${tabela} WHERE CODIGO = ?`, [codigo]);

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
      return getAll<Embarque>(
        `SELECT * FROM ${tabela} ORDER BY DATAEMISSAO DESC, CODIGO DESC LIMIT ? OFFSET ?`,
        [limite, offset],
      );
    },

    listarPorData(dataEmissao: string, limite = 100, offset = 0) {
      return getAll<Embarque>(
        `SELECT * FROM ${tabela} WHERE DATAEMISSAO = ? ORDER BY CODIGO LIMIT ? OFFSET ?`,
        [dataEmissao, limite, offset],
      );
    },

    buscarPorCodigo,

    buscar(termo: string, limite = 50) {
      const padrao = `%${termo}%`;
      return getAll<Embarque>(
        `SELECT * FROM ${tabela}
         WHERE ROMANEIO LIKE ? OR PLACA LIKE ? OR CODPEDIDO LIKE ? OR CODIGOCLIENTE LIKE ?
         ORDER BY DATAEMISSAO DESC, CODIGO DESC
         LIMIT ?`,
        [padrao, padrao, padrao, padrao, limite],
      );
    },

    somarKg(filtro: { dataEmissao?: string; romaneio?: string } = {}) {
      const condicoes: string[] = [];
      const parametros: ValorSQL[] = [];
      if (filtro.dataEmissao !== undefined) {
        condicoes.push('DATAEMISSAO = ?');
        parametros.push(filtro.dataEmissao);
      }
      if (filtro.romaneio !== undefined) {
        condicoes.push('ROMANEIO = ?');
        parametros.push(filtro.romaneio);
      }
      const where = condicoes.length > 0 ? ` WHERE ${condicoes.join(' AND ')}` : '';
      return (
        getOne<{ total: number }>(
          `SELECT COALESCE(SUM(QTDEKG), 0) AS total FROM ${tabela}${where}`,
          parametros,
        )?.total ?? 0
      );
    },

    salvar(embarque: Embarque) {
      salvarUpsert(tabela, ['CODIGO'], embarque as unknown as RegistroUpsert);
    },

    excluir(codigo: number) {
      const existia = buscarPorCodigo(codigo) !== null;
      emTransacao(() => {
        run(`DELETE FROM ${tabela} WHERE CODIGO = ?`, [codigo]);
        if (existia) {
          // A pesagem apagada não pode ser enviada ao ERP depois — remove o
          // evento pendente do outbox na mesma transação.
          removerOutboxPorSource(tabela === 'EMBARQUECX' ? 'embarquecx' : 'embarque', codigo);
        }
      });
      return existia;
    },
  };
}

// ---- EMBARQUE: expedição de quartos bovino ----

const repoEmbarque = criarRepositorioEmbarque('EMBARQUE');

/** Total de embarques de quartos lançados. */
export const contarEmbarques = repoEmbarque.contar;
/** Próximo código sequencial de embarque de quartos. */
export const novoCodigoEmbarque = repoEmbarque.novoCodigo;
/** Lista embarques de quartos do mais recente para o mais antigo (paginado). */
export const listarEmbarques = repoEmbarque.listar;
/** Lista os embarques de quartos de um dia de emissão. */
export const listarEmbarquesPorData = repoEmbarque.listarPorData;
/** Busca um embarque de quartos pela chave primária CODIGO. */
export const buscarEmbarquePorCodigo = repoEmbarque.buscarPorCodigo;
/** Busca embarques de quartos por ROMANEIO, PLACA, CODPEDIDO ou CODIGOCLIENTE. */
export const buscarEmbarques = repoEmbarque.buscar;
/** Soma de QTDEKG dos embarques de quartos (todos, um dia ou um romaneio). */
export const somarKgEmbarques = repoEmbarque.somarKg;
/** Grava (insere ou atualiza) um embarque de quartos. */
export const salvarEmbarque = repoEmbarque.salvar;
/** Exclui um embarque de quartos. Retorna true se existia. */
export const excluirEmbarque = repoEmbarque.excluir;

/**
 * Lista os embarques de um pedido (CODPEDIDO = codigo do pedido selecionado),
 * do mais recente para o mais antigo. Usado para carregar as pesagens já
 * gravadas quando o usuário seleciona um pedido na lista.
 */
export function listarEmbarquesPorNome(codigo: string, limite = 100): Embarque[] {
  return getAll<Embarque>(
    `SELECT * FROM EMBARQUE WHERE CODPEDIDO = ? ORDER BY DATAEMISSAO DESC, CODIGO DESC LIMIT ?`,
    [codigo, limite],
  );
}

/** Exclui um embarque de quartos pelo GTINFRIGO. Retorna true se existia. */
export function excluirEmbarquePorGtin(gtinFrigo: string): boolean {
  let existia = false;
  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM EMBARQUE WHERE GTINFRIGO = ?`,
      [gtinFrigo],
    );
    if (!existente) return;
    existia = true;
    run(`DELETE FROM EMBARQUE WHERE GTINFRIGO = ?`, [gtinFrigo]);
    // A pesagem apagada não pode ser enviada ao ERP depois — remove o
    // evento pendente do outbox na mesma transação.
    removerOutboxPorSource('embarque', existente.CODIGO);
  });
  return existia;
}

/**
 * Salva uma pesagem na tabela EMBARQUE com o mapeamento definido:
 * - CODIGO: auto-increment (omitido)
 * - CODPEDIDO / ROMANEIO: código do pedido selecionado
 * - PLACA: 'AAA1234'
 * - DATAEMISSAO / DATAVENCIMETO: data do pedido (formato ISO)
 * - CODIGOPRODUTO: código do produto da pesagem (etiqueta.CODPRODUTO)
 * - CODIGOCLIENTE: código do cliente do pedido selecionado
 * - QTDEPC: quantidade da pesagem (etiqueta.QTDE)
 * - QTDECX: 1
 * - QTDEKG: peso da pesagem (etiqueta.PESOKG)
 * - TIPOLANCAMENTO: 'M'
 * - GTINFRIGO: código escaneado/lançado (20 dígitos)
 * - CONSILIA: 'N'
 * - ALPHA: '1'
 * - USUARIO: 'Usu'
 * - STATUS: 'N'
 * - HORA: hora atual (HH:MM:SS)
 * - CODEMPRESA: 1
 * - SETOR: 3
 * - TIPO: NULL
 * - COD_PRODUTO: código do produto como inteiro
 * - VALOR: 0.00999999977648258
 * - RASTREIA: 'BANDA01   BOI 000______________________________0'
 * - FLAG: 0
 * - MARCA: NULL
 * - UNIDNEG: '000001'
 */
export interface DadosPesagemEmbarque {
  codigoPedido: string;
  dataPedido: string;
  codCliente: string;
  codigoProduto: string;
  qtde: number;
  pesoKg: number;
  gtinFrigo: string;
  codProdutoInt: number;
}

export function salvarPesagemEmbarque(dados: DadosPesagemEmbarque): number {
  let codigoGerado = 0;

  // A linha de EMBARQUE e o evento de sync são uma unidade: se qualquer parte
  // falhar, nenhuma das duas fica persistida localmente.
  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM EMBARQUE WHERE GTINFRIGO = ?`,
      [dados.gtinFrigo],
    );
    if (existente) {
      throw new Error('item já lançado favor verificar!');
    }

    const agora = new Date();
    const hora = agora.toTimeString().slice(0, 8); // HH:MM:SS

    const embarque: Embarque = {
      CODPEDIDO: dados.codigoPedido,
      ROMANEIO: dados.codigoPedido,
      PLACA: PADROES_EMBARQUE_ERP.placa,
      DATAEMISSAO: dados.dataPedido,
      DATAVENCIMETO: dados.dataPedido,
      CODIGOPRODUTO: dados.codigoProduto,
      CODIGOCLIENTE: dados.codCliente,
      QTDEPC: dados.qtde,
      QTDECX: PADROES_EMBARQUE_ERP.qtdeCaixas,
      QTDEKG: dados.pesoKg,
      TIPOLANCAMENTO: PADROES_EMBARQUE_ERP.tipoLancamento,
      GTINFRIGO: dados.gtinFrigo,
      CONSILIA: PADROES_EMBARQUE_ERP.consilia,
      ALPHA: PADROES_EMBARQUE_ERP.alpha,
      USUARIO: PADROES_EMBARQUE_ERP.usuario,
      STATUS: PADROES_EMBARQUE_ERP.status,
      HORA: hora,
      CODEMPRESA: PADROES_EMBARQUE_ERP.codEmpresa,
      SETOR: PADROES_EMBARQUE_ERP.setor,
      TIPO: PADROES_EMBARQUE_ERP.tipo,
      COD_PRODUTO: dados.codProdutoInt,
      VALOR: PADROES_EMBARQUE_ERP.valor,
      RASTREIA: PADROES_EMBARQUE_ERP.rastreia,
      FLAG: PADROES_EMBARQUE_ERP.flag,
      MARCA: PADROES_EMBARQUE_ERP.marca,
      UNIDNEG: PADROES_EMBARQUE_ERP.unidNeg,
    };

    salvarEmbarque(embarque);

    const gravado = getOne<Embarque>(
      `SELECT * FROM EMBARQUE WHERE GTINFRIGO = ?`,
      [dados.gtinFrigo],
    );
    if (!gravado?.CODIGO) {
      throw new Error('Pesagem gravada sem código local');
    }
    codigoGerado = gravado.CODIGO;

    registrarOperacaoOutbox({
      sourceCodigo: codigoGerado,
      payload: gravado as Record<string, unknown>,
    });
  });

  // Escoa o outbox em background (debounce): a pesagem acabou de entrar na
  // fila — sem isso ela ficaria local até a próxima reconexão/recarga.
  agendarFlushOutbox();

  return codigoGerado;
}
