import {
  fetchAllPedidos,
  fetchItensByPedido,
  findClienteByCodigo,
  findProdutoByCodigo,
  type Cliente as ClienteApi,
  type Item as ItemApi,
  type Pedido as PedidoApi,
  type Produto as ProdutoApi,
} from '../api/dataApi';
import { salvarCliente, type Cliente } from '../db/repositorios/clientes';
import { salvarPedidoComItens } from '../db/repositorios/pedidos';
import { salvarProduto } from '../db/repositorios/produtos';
import type { ItemPedido, Pedido } from '../db/repositorios/pedidos';
import { emTransacao, run } from '../db/database';

const codigoERP = (valor: number | null | undefined): string | null =>
  valor == null ? null : String(valor).padStart(6, '0');

function converterPedido(pedido: PedidoApi): Pedido {
  return {
    CODIGO: codigoERP(pedido.numpedido) ?? '',
    CODCLIENTE: codigoERP(pedido.codcliente),
    DATA: pedido.dtpedido,
    DT_PREVISTA: pedido.dtentrega,
    STATUS: pedido.status,
    TOTAL: pedido.valor_total,
    OBS1: pedido.observacao,
    DT_SIN_REC: pedido.DT_SINC_REC,
  };
}

function converterItem(item: ItemApi, nomeProduto: string | null): ItemPedido {
  return {
    CODIGO: codigoERP(item.numpedido) ?? '',
    ITEM: String(item.item),
    CODORCAMENTO: codigoERP(item.numpedido),
    CODPRODUTO: codigoERP(item.codproduto),
    PRODUTO: nomeProduto,
    QTDE: item.quantidade,
    UNITARIO: item.valor_unitario,
    TOTAL: item.valor_total,
  };
}

function converterCliente(cliente: ClienteApi): Cliente {
  return {
    CODIGO: codigoERP(cliente.codcliente) ?? '',
    NOME: cliente.razao_social,
    APELIDO: cliente.nome_fantasia,
    CPF: cliente.cnpj_cpf,
    ENDERECO: cliente.endereco,
    CIDADE: cliente.cidade,
    UF: cliente.uf,
    TELEFONE1: cliente.telefone,
    EMAIL: cliente.email,
  };
}

/**
 * Replaces the local mirror only after every server query succeeds.
 * The database implementation differs by platform, but its repository
 * contract is shared: SQLite on mobile and sql.js/IndexedDB on web.
 */
export async function baixarCadastrosParaMobile(): Promise<{
  pedidos: number;
  itens: number;
  clientes: number;
  produtos: number;
}> {
  const pedidos = await fetchAllPedidos();
  const itensPorPedido = await Promise.all(pedidos.map((pedido) => fetchItensByPedido(pedido.numpedido)));
  const itens = itensPorPedido.flat();

  const codigosClientes = [...new Set(pedidos.map((pedido) => pedido.codcliente).filter((codigo): codigo is number => codigo != null))];
  const clientes = (await Promise.all(codigosClientes.map(findClienteByCodigo))).filter(
    (cliente): cliente is ClienteApi => cliente !== null,
  );

  const codigosProdutos = [...new Set(itens
    .map((item) => item.codproduto)
    .filter((codigo): codigo is number => codigo != null))];
  const produtos = (await Promise.all(codigosProdutos.map(findProdutoByCodigo))).filter(
    (produto): produto is ProdutoApi => produto !== null,
  );
  const nomesProdutos = new Map<string, string | null>();
  produtos.forEach((produto) => nomesProdutos.set(String(produto.codproduto), produto.descricao));

  emTransacao(() => {
    run('DELETE FROM C000057');
    run('DELETE FROM C000056');
    run('DELETE FROM C000007');
    run('DELETE FROM C000025');

    clientes.forEach((cliente) => salvarCliente(converterCliente(cliente)));
    produtos.forEach((produto) =>
      salvarProduto({
        CODIGO: codigoERP(produto.codproduto) ?? '',
        PRODUTO: produto.descricao,
        UNIDADE: produto.unidade,
        NCM: produto.ncm,
        CEST: produto.cest,
        PESO_LIQUIDO: produto.peso_liquido,
        PESO: produto.peso_bruto,
      }),
    );

    for (let index = 0; index < pedidos.length; index++) {
      salvarPedidoComItens(
        converterPedido(pedidos[index]),
        itensPorPedido[index].map((item) =>
          converterItem(item, nomesProdutos.get(String(item.codproduto)) ?? null),
        ),
      );
    }
  });

  return { pedidos: pedidos.length, itens: itens.length, clientes: clientes.length, produtos: produtos.length };
}
