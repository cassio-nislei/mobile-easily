import React, { useEffect, useState } from 'react';
import { Screen } from '../types';
import { buscarPedidoPorCodigo, listarItensDoPedido } from '../db/repositorios/pedidos';
import { buscarProdutoPorCodigo } from '../db/repositorios/produtos';
import { listarEmbarquesPorNome } from '../db/repositorios/embarques';

interface RelatorioDetalhadoScreenProps {
  mudarTela: (tela: Screen) => void;
  /** Código do pedido selecionado na lista de relatórios */
  codigoPedido: string;
}

interface ItemResumo {
  codigo: string;
  produto: string;
  totalKgLancado: number;
  totalKgPedido: number;
  diferencaPeso: number;
  estoqueAtual: number;
}

const formatarPeso = (valor: number) => `${valor.toFixed(2).replace('.', ',')} kg`;

const RelatorioDetalhadoScreen: React.FC<RelatorioDetalhadoScreenProps> = ({
  mudarTela,
  codigoPedido,
}) => {
  const [itensResumo, setItensResumo] = useState<ItemResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [recarregar, setRecarregar] = useState(0);
  const [pedido, setPedido] = useState<{ CODIGO: string; DATA?: string | null } | null>(null);

  useEffect(() => {
    const carregarDados = async () => {
      if (!codigoPedido) {
        setCarregando(false);
        return;
      }

      setErro(null);
      setCarregando(true);
      try {
        // Busca dados do pedido
        const pedidoData = buscarPedidoPorCodigo(codigoPedido);
        if (pedidoData) {
          setPedido(pedidoData);
        }

        // Busca itens do pedido (C000057)
        const itensPedido = listarItensDoPedido(codigoPedido);

        // Busca embarques/pesagens lançadas para este pedido (EMBARQUE)
        const embarques = listarEmbarquesPorNome(codigoPedido);

        // Agrupa embarques por produto para somar o peso lançado
        const pesoLancadoPorProduto = new Map<string, number>();
        for (const e of embarques) {
          const codProduto = e.CODIGOPRODUTO ?? '';
          const peso = e.QTDEKG ?? 0;
          pesoLancadoPorProduto.set(codProduto, (pesoLancadoPorProduto.get(codProduto) ?? 0) + peso);
        }

        // Monta o resumo para cada item do pedido
        const resumo: ItemResumo[] = [];
        for (const item of itensPedido) {
          const codProduto = item.CODPRODUTO ?? '';
          const produto = buscarProdutoPorCodigo(codProduto);
          const totalKgPedido = item.QTDE ?? 0; // QTDE no pedido = peso total do item
          const totalKgLancado = pesoLancadoPorProduto.get(codProduto) ?? 0;
          const diferencaPeso = totalKgPedido - totalKgLancado;
          const estoqueAtual = (produto?.ESTOQUE ?? 0) - totalKgLancado;

          resumo.push({
            codigo: codProduto,
            produto: produto?.PRODUTO ?? item.PRODUTO ?? codProduto,
            totalKgLancado,
            totalKgPedido,
            diferencaPeso,
            estoqueAtual,
          });
        }

        setItensResumo(resumo);
      } catch (error) {
        // Sem estado de erro, a falha ficava invisível: a tela aparecia
        // vazia como se o pedido não tivesse pesagens.
        const mensagem = error instanceof Error ? error.message : 'Erro ao carregar o relatório local';
        console.error('Erro ao carregar relatório detalhado:', error);
        setItensResumo([]);
        setErro(mensagem);
      } finally {
        setCarregando(false);
      }
    };

    carregarDados();
  }, [codigoPedido, recarregar]);

  if (carregando) {
    return (
      <div id="tela-relatorio-detalhado" className="px-4 flex flex-col h-full items-center justify-center">
        <i className="fas fa-spinner fa-spin text-3xl text-[#1F3B56] mb-4"></i>
        <p className="text-sm font-bold text-gray-700">Carregando relatório...</p>
      </div>
    );
  }

  if (erro) {
    return (
      <div id="tela-relatorio-detalhado" className="px-4 flex flex-col h-full items-center justify-center text-center">
        <i className="fas fa-exclamation-triangle text-3xl text-red-600 mb-3"></i>
        <p className="text-sm font-bold text-gray-700">Não foi possível carregar o relatório</p>
        <p className="text-xs text-gray-500 mt-1 mb-4">{erro}</p>
        <button
          type="button"
          onClick={() => setRecarregar((atual) => atual + 1)}
          className="bg-[#1F3B56] hover:bg-gray-800 text-white text-xs font-bold uppercase px-5 py-3 rounded-md"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div id="tela-relatorio-detalhado" className="px-4 flex flex-col h-full">
      <div className="flex items-center justify-between mb-4 shrink-0">
        <div className="flex items-center">
          <button
            onClick={() => mudarTela('relatorios')}
            className="text-gray-600 mr-3 text-lg"
          >
            <i className="fas fa-arrow-left"></i>
          </button>
          <h2 className="text-sm font-bold text-gray-800">RELATÓRIO DETALHADO</h2>
        </div>
        <span className="text-xs text-gray-500">
          <i className="fas fa-battery-full"></i> 100%
        </span>
      </div>

      {/* Cabeçalho do pedido */}
      <div className="bg-white border border-gray-300 rounded-md p-3 mb-4 shadow-sm shrink-0">
        <p className="text-gray-800 font-bold text-xs mb-1">Pedido: {pedido?.CODIGO ?? codigoPedido}</p>
        <p className="text-[10px] text-gray-500">Data: {pedido?.DATA ?? '—'}</p>
      </div>

      {/* Lista de itens com resumo */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
        {itensResumo.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
            <i className="fas fa-inbox text-3xl mb-2"></i>
            <p className="text-sm">Nenhum item encontrado neste pedido</p>
          </div>
        ) : (
          <div className="space-y-2">
            {itensResumo.map((item, index) => (
              <div
                key={`${item.codigo}-${index}`}
                className="bg-white border border-gray-300 rounded-md p-3 shadow-sm"
              >
                <div className="flex justify-between items-start mb-2">
                  <p className="font-bold text-sm text-gray-900 truncate pr-2">
                    {item.codigo} - {item.produto}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-gray-50 rounded p-2">
                    <p className="text-gray-500 font-bold">Kg Lançado</p>
                    <p className="font-bold text-gray-800">{formatarPeso(item.totalKgLancado)}</p>
                  </div>
                  <div className="bg-gray-50 rounded p-2">
                    <p className="text-gray-500 font-bold">Kg no Pedido</p>
                    <p className="font-bold text-gray-800">{formatarPeso(item.totalKgPedido)}</p>
                  </div>
                  <div className={`bg-gray-50 rounded p-2 ${item.diferencaPeso < 0 ? 'bg-red-50' : ''}`}>
                    <p className="text-gray-500 font-bold">Diferença</p>
                    <p className={`font-bold ${item.diferencaPeso < 0 ? 'text-red-600' : 'text-gray-800'}`}>
                      {formatarPeso(item.diferencaPeso)}
                    </p>
                  </div>
                  <div className={`bg-gray-50 rounded p-2 ${item.estoqueAtual < 0 ? 'bg-red-50' : ''}`}>
                    <p className="text-gray-500 font-bold">Estoque Atual</p>
                    <p className={`font-bold ${item.estoqueAtual < 0 ? 'text-red-600' : 'text-gray-800'}`}>
                      {formatarPeso(item.estoqueAtual)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default RelatorioDetalhadoScreen;