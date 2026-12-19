/**
 * Repositório de expedição de miúdos (tabela EMBARQUECX — espelho do ERP).
 *
 * Estrutura idêntica à EMBARQUE (quartos bovino): todas as operações vêm
 * da mesma fábrica (`criarRepositorioEmbarque`), mudando apenas a tabela.
 * A interface `EmbarqueCx` é um apelido da `Embarque`.
 */

import { criarRepositorioEmbarque, type Embarque } from './embarques';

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
