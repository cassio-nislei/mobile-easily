/**
 * Relatório Detalhado: por item do pedido — kg lançado, kg pedido, diferença
 * e estoque, com negativos destacados em vermelho.
 *
 * Porta RN (diff do web):
 * - Cards `grid grid-cols-2` → flex-row flex-wrap gap-2 com w-[48%].
 * - Classes condicionais (bg-red-50 / text-red-600 em diferença/estoque
 *   negativos) são literais completas — extraídas pelo content do Tailwind.
 * - `fa-spinner fa-spin` → ActivityIndicator; truncate → numberOfLines={1};
 *   `space-y-2` → gap-2; shadow removido.
 */

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import type { Screen } from '../types';
import { buscarPedidoPorCodigo, listarItensDoPedido } from '../db/repositorios/pedidos';
import { buscarProdutoPorCodigo } from '../db/repositorios/produtos';
import { listarEmbarquesPorNome } from '../db/repositorios/embarques';
import { useBattery } from '../hooks/useBattery';
import Icone from './Icone';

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
const normalizarCodigo = (valor: string | number | null | undefined) =>
  String(valor ?? '').trim().replace(/^0+(?=\d)/, '');

const RelatorioDetalhadoScreen: React.FC<RelatorioDetalhadoScreenProps> = ({
  mudarTela,
  codigoPedido,
}) => {
  const { rotulo: rotuloBateria } = useBattery();
  const [itensResumo, setItensResumo] = useState<ItemResumo[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [pedido, setPedido] = useState<{ CODIGO: string; DATA?: string | null } | null>(null);

  useEffect(() => {
    const carregarDados = async () => {
      if (!codigoPedido) {
        setCarregando(false);
        return;
      }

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
          const codProduto = normalizarCodigo(e.CODIGOPRODUTO);
          const peso = e.QTDEKG ?? 0;
          pesoLancadoPorProduto.set(codProduto, (pesoLancadoPorProduto.get(codProduto) ?? 0) + peso);
        }

        // Monta o resumo para cada item do pedido
        const resumo: ItemResumo[] = [];
        for (const item of itensPedido) {
          const codProduto = normalizarCodigo(item.CODPRODUTO);
          const produto = buscarProdutoPorCodigo(item.CODPRODUTO ?? codProduto);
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
        console.error('Erro ao carregar relatório detalhado:', error);
      } finally {
        setCarregando(false);
      }
    };

    carregarDados();
  }, [codigoPedido]);

  if (carregando) {
    return (
      <View className="flex-1 px-4 items-center justify-center">
        <ActivityIndicator size="large" color="#1F3B56" />
        <Text className="text-sm font-bold text-gray-700 mt-4">Carregando relatório...</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 px-4 flex flex-col">
      <View className="flex flex-row items-center justify-between mb-4 shrink-0">
        <View className="flex flex-row items-center">
          <Pressable onPress={() => mudarTela('relatorios')} className="mr-3 p-1" hitSlop={8}>
            <Icone nome="arrow-left" tamanho={18} cor="#4b5563" />
          </Pressable>
          <Text className="text-sm font-bold text-gray-800">RELATÓRIO DETALHADO</Text>
        </View>
        <Text className="text-xs text-gray-500">
          <Icone nome="battery-full" tamanho={12} cor="#6b7280" /> {rotuloBateria}
        </Text>
      </View>

      {/* Cabeçalho do pedido */}
      <View className="bg-white border border-gray-300 rounded-md p-3 mb-4 shrink-0">
        <Text className="text-gray-800 font-bold text-xs mb-1">
          Pedido: {pedido?.CODIGO ?? codigoPedido}
        </Text>
        <Text className="text-[10px] text-gray-500">Data: {pedido?.DATA ?? '—'}</Text>
      </View>

      {/* Lista de itens com resumo */}
      <ScrollView
        className="flex-1 min-h-0"
        contentContainerClassName="gap-2 pb-4"
        showsVerticalScrollIndicator={false}
      >
        {itensResumo.length === 0 ? (
          <View className="flex flex-col items-center justify-center py-8">
            <Icone nome="inbox" tamanho={32} cor="#9ca3af" />
            <Text className="text-sm text-gray-400 mt-2">Nenhum item encontrado neste pedido</Text>
          </View>
        ) : (
          itensResumo.map((item, index) => (
            <View
              key={`${item.codigo}-${index}`}
              className="bg-white border border-gray-300 rounded-md p-3"
            >
              <View className="flex flex-row justify-between items-start mb-2">
                <Text className="font-bold text-sm text-gray-900 pr-2 flex-1" numberOfLines={1}>
                  {item.codigo} - {item.produto}
                </Text>
              </View>

              <View className="flex-row flex-wrap gap-2">
                <View className="w-[48%] bg-gray-50 rounded p-2">
                  <Text className="text-gray-500 font-bold text-[10px]">Kg Lançado</Text>
                  <Text className="font-bold text-gray-800 text-xs">
                    {formatarPeso(item.totalKgLancado)}
                  </Text>
                </View>
                <View className="w-[48%] bg-gray-50 rounded p-2">
                  <Text className="text-gray-500 font-bold text-[10px]">Kg no Pedido</Text>
                  <Text className="font-bold text-gray-800 text-xs">
                    {formatarPeso(item.totalKgPedido)}
                  </Text>
                </View>
                <View className={`w-[48%] rounded p-2 ${item.diferencaPeso < 0 ? 'bg-red-50' : 'bg-gray-50'}`}>
                  <Text className="text-gray-500 font-bold text-[10px]">Diferença</Text>
                  <Text
                    className={`font-bold text-xs ${item.diferencaPeso < 0 ? 'text-red-600' : 'text-gray-800'}`}
                  >
                    {formatarPeso(item.diferencaPeso)}
                  </Text>
                </View>
                <View className={`w-[48%] rounded p-2 ${item.estoqueAtual < 0 ? 'bg-red-50' : 'bg-gray-50'}`}>
                  <Text className="text-gray-500 font-bold text-[10px]">Estoque Atual</Text>
                  <Text
                    className={`font-bold text-xs ${item.estoqueAtual < 0 ? 'text-red-600' : 'text-gray-800'}`}
                  >
                    {formatarPeso(item.estoqueAtual)}
                  </Text>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
};

export default RelatorioDetalhadoScreen;
