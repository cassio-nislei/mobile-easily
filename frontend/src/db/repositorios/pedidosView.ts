import { getAll, getOne } from '../database';

export interface pedidoView {
  PEDIDO: string;
  CLIENTE: string;
  ANDAMENTO: string;
  OBS1: string;
  PRODUTOS: number;
  DATA: string;
}

const SQL_PEDIDO = `SELECT c000056.codigo AS PEDIDO, c000007.apelido AS CLIENTE, c000056.andamento AS ANDAMENTO, c000056.obs1 AS OBS1, (select count(c000057.codorcamento) from c000057 where c000057.codorcamento = c000056.codigo) AS PRODUTOS, c000056.data AS DATA from c000056 inner join c000007 on c000056.codcliente = c000007.codigo`;

export function listarPedidosView(limite = 100): pedidoView[] {
  return getAll<pedidoView>(`${SQL_PEDIDO} ORDER BY c000056.codigo DESC LIMIT ?`, [limite]);
}

export function buscarPedacoView(codigo: string): pedidoView | null {
  return getOne<pedidoView>(`${SQL_PEDIDO} WHERE c000056.codigo = :codigo`, { codigo });
}

/** Campos do cabeçalho C000056 usados como filtro ao iniciar uma pesagem. */
export interface FiltroPesagem {
  CODIGO: string;
  CODCLIENTE: string | null;
  DATA: string | null;
}

export function buscarFiltroPesagem(codigo: string): FiltroPesagem | null {
  return getOne<FiltroPesagem>(
    `SELECT c000056.codigo AS CODIGO, c000056.codcliente AS CODCLIENTE, c000056.data AS DATA FROM c000056 WHERE c000056.codigo = :codigo`,
    { codigo },
  );
}
