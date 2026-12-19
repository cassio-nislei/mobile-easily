/**
 * Repositório de estoque (tabela C000100 — espelho do ERP).
 *
 * A interface `EstoqueProduto` cobre as 27 colunas da tabela. A chave é
 * composta (CODPRODUTO + CODFILIAL); os demais campos são opcionais/
 * nullable, então o upsert aceita objetos parciais (só os campos
 * informados são gravados).
 *
 * NUMERIC(15,4) chega como number; DATAMOV/ULTIMA_ENTRADA/ULTIMA_SAIDA
 * (DATE/TIMESTAMP) como string ISO; ULTIMAMOD (TIME) como string HH:MM:SS.
 */

import { type RegistroUpsert, getAll, getOne, run, salvarUpsert } from '../database';

export interface EstoqueProduto {
  CODPRODUTO: string;
  CODFILIAL: string;
  ESTOQUE_INICIAL?: number | null;
  ENTRADAS?: number | null;
  SAIDAS?: number | null;
  ESTOQUE_ATUAL?: number | null;
  ULTIMA_ENTRADA?: string | null;
  ULTIMA_SAIDA?: string | null;
  NOTA_FISCAL?: string | null;
  CODLOJA?: number | null;
  DATAMOV?: string | null;
  IDMOVLOJA?: string | null;
  CODEMPRESA?: number | null;
  ESTOQUE_ANT?: number | null;
  ULTIMAALT?: string | null;
  ULTIMAMOD?: string | null;
  DIFERE?: number | null;
  CODIGO?: number | null;
  IDONLINE?: number | null;
  PCINICIAL?: number | null;
  PCANTERIOR?: number | null;
  PCENTRADA?: number | null;
  PCSAIDA?: number | null;
  PCESTOQUEATUAL?: number | null;
  IND_EST?: number | null;
  COD_PART?: string | null;
  UNIDNEG?: string | null;
}

/** Total de saldos de estoque cadastrados. */
export function contarEstoque(): number {
  return getOne<{ total: number }>('SELECT COUNT(*) AS total FROM C000100')?.total ?? 0;
}

/** Lista saldos de estoque ordenados por CODPRODUTO (paginado). */
export function listarEstoque(limite = 100, offset = 0): EstoqueProduto[] {
  return getAll<EstoqueProduto>(
    'SELECT * FROM C000100 ORDER BY CODPRODUTO, CODFILIAL LIMIT ? OFFSET ?',
    [limite, offset],
  );
}

/** Lista o estoque de uma filial, ordenado por CODPRODUTO (paginado). */
export function listarEstoquePorFilial(codFilial: string, limite = 100, offset = 0): EstoqueProduto[] {
  return getAll<EstoqueProduto>(
    'SELECT * FROM C000100 WHERE CODFILIAL = ? ORDER BY CODPRODUTO LIMIT ? OFFSET ?',
    [codFilial, limite, offset],
  );
}

/** Busca o saldo de um produto numa filial (chave composta). */
export function buscarEstoquePorProduto(codProduto: string, codFilial: string): EstoqueProduto | null {
  return getOne<EstoqueProduto>(
    'SELECT * FROM C000100 WHERE CODPRODUTO = ? AND CODFILIAL = ?',
    [codProduto, codFilial],
  );
}

/** Busca saldos por CODPRODUTO, CODFILIAL ou COD_PART (termo parcial). */
export function buscarEstoque(termo: string, limite = 50): EstoqueProduto[] {
  const padrao = `%${termo}%`;
  return getAll<EstoqueProduto>(
    `SELECT * FROM C000100
     WHERE CODPRODUTO LIKE ? OR CODFILIAL LIKE ? OR COD_PART LIKE ?
     ORDER BY CODPRODUTO, CODFILIAL
     LIMIT ?`,
    [padrao, padrao, padrao, limite],
  );
}

/**
 * Grava (insere ou atualiza) um saldo de estoque. Aceita objeto parcial:
 * apenas os campos informados (além de CODPRODUTO/CODFILIAL) são gravados.
 */
export function salvarEstoque(item: EstoqueProduto): void {
  salvarUpsert('C000100', ['CODPRODUTO', 'CODFILIAL'], item as unknown as RegistroUpsert);
}

/** Exclui o saldo de um produto numa filial. Retorna true se existia. */
export function excluirEstoque(codProduto: string, codFilial: string): boolean {
  const existia = buscarEstoquePorProduto(codProduto, codFilial) !== null;
  run('DELETE FROM C000100 WHERE CODPRODUTO = ? AND CODFILIAL = ?', [codProduto, codFilial]);
  return existia;
}
