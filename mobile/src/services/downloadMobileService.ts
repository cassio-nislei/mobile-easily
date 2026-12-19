import {
  fetchAllPedidos,
  fetchItensByPedido,
  findClienteByCodigo,
  fetchProdutosByCodigos,
  fetchAllEstoque,
  type Cliente as ClienteApi,
  type Item as ItemApi,
  type Pedido as PedidoApi,
  type Produto as ProdutoApi,
  type EstoqueItem,
} from '../api/dataApi';
import { salvarCliente, type Cliente } from '../db/repositorios/clientes';
import { salvarPedidoComItens } from '../db/repositorios/pedidos';
import { salvarProduto } from '../db/repositorios/produtos';
import { salvarEstoque } from '../db/repositorios/estoque';
import type { ItemPedido, Pedido } from '../db/repositorios/pedidos';
import { emTransacao, run } from '../db/database';

const texto = (valor: unknown): string | null => {
  if (valor == null) return null;
  return String(valor);
};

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

export async function baixarCadastrosParaMobile(): Promise<{
  pedidos: number;
  itens: number;
  clientes: number;
  produtos: number;
  estoque: number;
}> {
  const pedidos = await fetchAllPedidos();
  const itensPorPedido = await Promise.all(pedidos.map((pedido) => fetchItensByPedido(pedido.numpedido)));
  const itens = itensPorPedido.flat();

  const codigosClientes = [...new Set(pedidos.map((pedido) => pedido.codcliente).filter((codigo): codigo is number => codigo != null))];
  const clientes = (await Promise.all(codigosClientes.map(findClienteByCodigo))).filter(
    (cliente): cliente is ClienteApi => cliente !== null,
  );

  // Baixar estoque (C000100) - todos os dados da tabela local, já filtrados pelo backend
  // O backend filtra por USA_BALANCA = 1 no sincronismo Firebird→SQLite.
  // Erro aqui NÃO é engolido: sem estoque o relatório local fica vazio e o
  // usuário precisa saber que a carga falhou, não que veio zero saldo.
  // Movido para antes dos produtos para extrair códigos e expandir a lista.
  const estoques: EstoqueItem[] = await fetchAllEstoque();

  // REGRA: Produtos vêm de duas fontes:
  // 1. Itens de pedidos (codProduto dos itens baixados)
  // 2. Produtos que têm estoque (USA_BALANCA = '1')
  const codigosProdutosPedidos = new Set(
    itens.map((item) => item.codproduto).filter((codigo): codigo is number => codigo != null),
  );
  const codigosProdutosEstoque = new Set(
    estoques.map((e) => parseInt(String(e.codproduto), 10)).filter((c) => Number.isFinite(c)),
  );
  const codigosProdutos = [...new Set([...codigosProdutosPedidos, ...codigosProdutosEstoque])];

  const produtos = await fetchProdutosByCodigos(codigosProdutos);
  const nomesProdutos = new Map<string, string | null>();
  produtos.forEach((produto) => nomesProdutos.set(String(produto.codproduto), produto.descricao));

  // As consultas acima já foram concluídas no servidor configurado. Só então
  // substituímos o espelho local, para que registros de um servidor anterior
  // não continuem visíveis quando o novo servidor não os possuir.
  emTransacao(() => {
    run('DELETE FROM C000057');
    run('DELETE FROM C000056');
    run('DELETE FROM C000007');
    run('DELETE FROM C000025');
    run('DELETE FROM C000100'); // Limpar estoque anterior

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

    // Salvar estoque no SQLite local
    // O backend já filtra por USA_BALANCA = 1, então usamos todos os dados recebidos
    estoques.forEach((estoque) => {
      salvarEstoque({
        CODPRODUTO: codigoERP(estoque.codproduto) ?? '',
        CODFILIAL: estoque.codfilial || '000001',
        ESTOQUE_ATUAL: estoque.saldo_atual ?? 0,
        DATAMOV: estoque.updated_at ?? new Date().toISOString(),
      });
    });
  });

  return { pedidos: pedidos.length, itens: itens.length, clientes: clientes.length, produtos: produtos.length, estoque: estoques.length };
}