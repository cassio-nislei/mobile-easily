/**
 * Repositório de pedidos (tabelas C000056 e C000057 — espelho do ERP).
 *
 * C000056 é o cabeçalho do pedido (chave CODIGO); C000057 são os itens,
 * chaveados por (CODIGO do pedido pai + ITEM). Excluir um pedido remove
 * seus itens na mesma transação; `salvarPedidoComItens` grava o cabeçalho
 * e todos os itens atomicamente.
 *
 * NUMERIC(15,3) chega como number; TIMESTAMP/DATE como string ISO;
 * ASSINA/CLIENTE_FOTO (BLOB binário) como Uint8Array.
 */

import { type RegistroUpsert, emTransacao, getAll, getOne, run, salvarUpsert } from '../database';

export interface Pedido {
  CODIGO: string;
  DATA?: string | null;
  CODCLIENTE?: string | null;
  CODVENDEDOR?: string | null;
  SUBTOTAL?: number | null;
  DESCONTO?: number | null;
  ACRESCIMO?: number | null;
  TOTAL?: number | null;
  OBS1?: string | null;
  OBS2?: string | null;
  OBS3?: string | null;
  OBS4?: string | null;
  CODNF?: string | null;
  CODVENDA?: string | null;
  GERA_NF?: number | null;
  QTDE_MESES?: number | null;
  CONDPAGTOCLIENTE?: string | null;
  PEND_ENTRADA?: number | null;
  PEND_CHEQUE?: number | null;
  PEND_CARTAO?: number | null;
  STATUS?: string | null;
  AUTORIZADO?: string | null;
  RESP?: string | null;
  ANDAMENTO?: string | null;
  DT_PREVISTA?: string | null;
  PLATAFORMA?: string | null;
  NOME_VENDEDOR?: string | null;
  ENTRADA?: number | null;
  DT_SINC_ENV?: string | null;
  DT_SIN_REC?: string | null;
  ASSINA?: Uint8Array | null;
  CLIENTE_FOTO?: Uint8Array | null;
  UNIDNEG?: string | null;
  CODCLIENTEABATE?: number | null;
}

export interface ItemPedido {
  /** Código do pedido pai (C000056.CODIGO) */
  CODIGO: string;
  /** Numeração sequencial do item no pedido */
  ITEM: string;
  CODPRODUTO?: string | null;
  PRODUTO?: string | null;
  UNIDADE?: string | null;
  QTDE?: number | null;
  UNITARIO?: number | null;
  DESCONTO?: number | null;
  ACRESCIMO?: number | null;
  TOTAL?: number | null;
  CODORCAMENTO?: string | null;
  CODBARRA?: string | null;
  NCM?: string | null;
  LOTE?: string | null;
  IND?: number | null;
  NUMERACAO?: string | null;
  CST?: string | null;
  ICMS?: string | null;
  CFOP?: string | null;
  ALIQUOTA?: number | null;
  CODGRADE?: string | null;
  TIPO?: number | null;
  SERIAL?: string | null;
  TERMINAL?: string | null;
  CODSUBGRUPO?: string | null;
  PISCOFINS?: string | null;
  SERIAL_CODINT?: string | null;
  GRADE_CODINT?: string | null;
  OBS?: string | null;
  XITEM?: string | null;
  XPED?: string | null;
  PCS?: number | null;
  UNIDNEG?: string | null;
}

// ---- C000056: cabeçalho do pedido ----

/** Total de pedidos cadastrados. */
export function contarPedidos(): number {
  return getOne<{ total: number }>('SELECT COUNT(*) AS total FROM C000056')?.total ?? 0;
}

/** Lista pedidos do mais recente para o mais antigo (paginado). */
export function listarPedidos(limite = 100, offset = 0): Pedido[] {
  return getAll<Pedido>(
    'SELECT * FROM C000056 ORDER BY DATA DESC LIMIT ? OFFSET ?',
    [limite, offset],
  );
}

/** Busca um pedido pela chave primária CODIGO. */
export function buscarPedidoPorCodigo(codigo: string): Pedido | null {
  return getOne<Pedido>('SELECT * FROM C000056 WHERE CODIGO = ?', [codigo]);
}

/** Busca pedidos por CODIGO, CODCLIENTE ou CODVENDEDOR (termo parcial). */
export function buscarPedidos(termo: string, limite = 50): Pedido[] {
  const padrao = `%${termo}%`;
  return getAll<Pedido>(
    `SELECT * FROM C000056
     WHERE CODIGO LIKE ? OR CODCLIENTE LIKE ? OR CODVENDEDOR LIKE ?
     ORDER BY DATA DESC
     LIMIT ?`,
    [padrao, padrao, padrao, limite],
  );
}

/**
 * Grava (insere ou atualiza) o cabeçalho de um pedido. Aceita objeto
 * parcial: apenas os campos informados (além de CODIGO) são gravados.
 */
export function salvarPedido(pedido: Pedido): void {
  salvarUpsert('C000056', ['CODIGO'], pedido as unknown as RegistroUpsert);
}

/**
 * Exclui um pedido e todos os seus itens, numa única transação.
 * Retorna true se o pedido existia e foi excluído.
 */
export function excluirPedido(codigo: string): boolean {
  const existia = buscarPedidoPorCodigo(codigo) !== null;
  emTransacao(() => {
    run('DELETE FROM C000057 WHERE CODIGO = ?', [codigo]);
    run('DELETE FROM C000056 WHERE CODIGO = ?', [codigo]);
  });
  return existia;
}

// ---- C000057: itens do pedido ----

/** Total de itens (de todos os pedidos, ou de um pedido específico). */
export function contarItens(codigoPedido?: string): number {
  if (codigoPedido === undefined) {
    return getOne<{ total: number }>('SELECT COUNT(*) AS total FROM C000057')?.total ?? 0;
  }
  return getOne<{ total: number }>('SELECT COUNT(*) AS total FROM C000057 WHERE CODIGO = ?', [
    codigoPedido,
  ])?.total ?? 0;
}

/** Lista os itens de um pedido, na ordem de numeração. */
export function listarItensDoPedido(codigoPedido: string): ItemPedido[] {
  return getAll<ItemPedido>(
    'SELECT * FROM C000057 WHERE CODIGO = ? ORDER BY ITEM',
    [codigoPedido],
  );
}

/** Busca o nome do produto gravado no item do pedido. */
export function buscarNomeProdutoDoPedido(codigoPedido: string, codigoProduto: string): string | null {
  return getOne<{ PRODUTO: string | null }>(
    `SELECT PRODUTO FROM C000057
     WHERE ltrim(CODIGO, '0') = ltrim(?, '0')
       AND ltrim(CODPRODUTO, '0') = ltrim(?, '0')
       AND TRIM(COALESCE(PRODUTO, '')) <> ''
     LIMIT 1`,
    [codigoPedido, codigoProduto],
  )?.PRODUTO ?? null;
}

/** Busca um item específico de um pedido (chave composta CODIGO + ITEM). */
export function buscarItemDoPedido(codigoPedido: string, item: string): ItemPedido | null {
  return getOne<ItemPedido>('SELECT * FROM C000057 WHERE CODIGO = ? AND ITEM = ?', [
    codigoPedido,
    item,
  ]);
}

/**
 * Grava (insere ou atualiza) um item de pedido. Aceita objeto parcial:
 * apenas os campos informados (além de CODIGO/ITEM) são gravados.
 */
export function salvarItemPedido(item: ItemPedido): void {
  salvarUpsert('C000057', ['CODIGO', 'ITEM'], item as unknown as RegistroUpsert);
}

/** Exclui um item de um pedido. Retorna true se existia e foi excluído. */
export function excluirItemPedido(codigoPedido: string, item: string): boolean {
  const existia = buscarItemDoPedido(codigoPedido, item) !== null;
  run('DELETE FROM C000057 WHERE CODIGO = ? AND ITEM = ?', [codigoPedido, item]);
  return existia;
}

// ---- pedido + itens juntos ----

/**
 * Grava o cabeçalho do pedido e todos os seus itens numa única transação
 * (ou tudo persiste, ou nada). O CODIGO de cada item é forçado ao CODIGO
 * do pedido, garantindo consistência entre o par C000056/C000057.
 */
export function salvarPedidoComItens(pedido: Pedido, itens: ItemPedido[]): void {
  emTransacao(() => {
    salvarPedido(pedido);
    for (const item of itens) {
      salvarItemPedido({ ...item, CODIGO: pedido.CODIGO });
    }
  });
}
