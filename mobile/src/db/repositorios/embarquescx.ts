/**
 * Repositório de expedição de miúdos (tabela EMBARQUECX — espelho do ERP).
 *
 * Estrutura idêntica à EMBARQUE (quartos bovino): todas as operações vêm
 * da mesma fábrica (`criarRepositorioEmbarque`), mudando apenas a tabela.
 * A interface `EmbarqueCx` é um apelido da `Embarque`.
 */

import { criarRepositorioEmbarque, type DadosPesagemEmbarque, type Embarque } from './embarques';
import { emTransacao, getAll, getOne, run } from '../database';
import { registrarOperacaoOutbox, removerOutboxPorSource } from './syncOutbox';

export type EmbarqueCx = Embarque;

const repoEmbarqueCx = criarRepositorioEmbarque('EMBARQUECX');

/** Total de expedições de miúdos lançadas. */
export const contarEmbarquesCx = repoEmbarqueCx.contar;
/** Próximo código sequencial de expedição de miúdos. */
export const novoCodigoEmbarqueCx = repoEmbarqueCx.novoCodigo;
/** Lista expedições de miúdos do mais recente para o mais antigo (paginado). */
export const listarEmbarquesCx = repoEmbarqueCx.listar;
/** Lista as expedições de miúdos de um dia de emissão. */
export const listarEmbarquesCxPorData = repoEmbarqueCx.listarPorData;

/** Lista os lançamentos de miúdos de um pedido (CODPEDIDO), do mais recente para o mais antigo. */
export function listarEmbarquesCxPorNome(codigo: string, limite = 100): EmbarqueCx[] {
  return getAll<EmbarqueCx>(
    `SELECT * FROM EMBARQUECX
     WHERE ltrim(CODPEDIDO, '0') = ltrim(?, '0')
     ORDER BY DATAEMISSAO DESC, CODIGO DESC LIMIT ?`,
    [codigo, limite],
  );
}

/** Busca uma expedição de miúdos pela chave primária CODIGO. */
export const buscarEmbarqueCxPorCodigo = repoEmbarqueCx.buscarPorCodigo;
/** Busca expedições de miúdos por ROMANEIO, PLACA, CODPEDIDO ou CODIGOCLIENTE. */
export const buscarEmbarquesCx = repoEmbarqueCx.buscar;
/** Soma de QTDEKG das expedições de miúdos (todas, um dia ou um romaneio). */
export const somarKgEmbarquesCx = repoEmbarqueCx.somarKg;
/** Grava (insere ou atualiza) uma expedição de miúdos. */
export const salvarEmbarqueCx = repoEmbarqueCx.salvar;
/** Exclui uma expedição de miúdos. Retorna true se existia. */
export const excluirEmbarqueCx = repoEmbarqueCx.excluir;

/**
 * Salva uma pesagem na tabela EMBARQUECX (miúdos) com o mesmo mapeamento da
 * EMBARQUE — mudança apenas na tabela de destino e na entidade do outbox.
 */
export interface DadosPesagemEmbarqueCx {
  codigoPedido: string;
  dataPedido: string;
  codCliente: string;
  codigoProduto: string;
  qtde: number;
  pesoKg: number;
  gtinFrigo: string;
  codProdutoInt: number;
}

export function salvarPesagemEmbarqueCx(dados: DadosPesagemEmbarqueCx): number {
  let codigoGerado = 0;

  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM EMBARQUECX WHERE GTINFRIGO = ?`,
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
      PLACA: 'AAA1234',
      DATAEMISSAO: dados.dataPedido,
      DATAVENCIMETO: dados.dataPedido,
      CODIGOPRODUTO: dados.codigoProduto,
      CODIGOCLIENTE: dados.codCliente,
      QTDEPC: dados.qtde,
      QTDECX: 1,
      QTDEKG: dados.pesoKg,
      TIPOLANCAMENTO: 'M',
      GTINFRIGO: dados.gtinFrigo,
      CONSILIA: 'N',
      ALPHA: '1',
      USUARIO: 'Usu',
      STATUS: 'N',
      HORA: hora,
      CODEMPRESA: 1,
      SETOR: 3,
      TIPO: null,
      COD_PRODUTO: dados.codProdutoInt,
      VALOR: 0.00999999977648258,
      RASTREIA: 'BANDA01   BOI 000______________________________0',
      FLAG: 0,
      MARCA: null,
      UNIDNEG: '000001',
    };

    salvarEmbarqueCx(embarque);

    const gravado = getOne<Embarque>(
      `SELECT * FROM EMBARQUECX WHERE GTINFRIGO = ?`,
      [dados.gtinFrigo],
    );
    if (!gravado?.CODIGO) {
      throw new Error('Pesagem gravada sem código local');
    }
    codigoGerado = gravado.CODIGO;

    registrarOperacaoOutbox({
      sourceCodigo: codigoGerado,
      entity: 'embarquecx',
      payload: gravado as Record<string, unknown>,
    });
  });

  return codigoGerado;
}

/** Exclui um lançamento de miúdos pelo GTINFRIGO. Retorna true se existia. */
export function excluirEmbarqueCxPorGtin(gtinFrigo: string): boolean {
  let existia = false;
  emTransacao(() => {
    const existente = getOne<{ CODIGO: number }>(
      `SELECT CODIGO FROM EMBARQUECX WHERE GTINFRIGO = ?`,
      [gtinFrigo],
    );
    if (!existente) return;
    existia = true;
    run(`DELETE FROM EMBARQUECX WHERE GTINFRIGO = ?`, [gtinFrigo]);
    removerOutboxPorSource('embarquecx', existente.CODIGO);
  });
  return existia;
}
