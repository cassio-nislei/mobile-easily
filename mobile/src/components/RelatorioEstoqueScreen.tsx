/**
 * Relatório de Estoque Local (mobile-only).
 *
 * Tabela:
 *   produto | inicial | saída | entrada | estoque
 *
 * - inicial  → saldo do último sincronismo (C000100.ESTOQUE_ATUAL)
 * - saída    → soma dos lançamentos do produto no embarque
 * - entrada  → soma dos lançamentos do produto em desossa/miúdos
 * - estoque  → inicial − saída + entrada
 * - filtro   → apenas produtos com USA_BALANCA = 1 ou 2 na C000025
 *
 * A tela NÃO tem filtro de data: os valores são o total acumulado dos
 * movimentos locais aplicados sobre o saldo do último sincronismo.
 * Produtos que NÃO usam balança (USA_BALANCA = 0 ou NULL) são filtrados
 * — o relatório mostra apenas produtos pesados na balança.
 * No rodapé fica o aviso de que o cálculo é baseado apenas no último sincronismo.
 *
 * Os dados vêm exclusivamente do banco local do aparelho (offline-first);
 * recarrega ao voltar para a tela, pois podem ter entrado novas pesagens ou
 * lançamentos de produção.
 */

import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { Screen } from '../types';
import {
  montarRelatorioEstoque,
  type RelatorioEstoque,
} from '../db/repositorios/relatorioEstoque';
import { useBattery } from '../hooks/useBattery';
import Icone from './Icone';

interface RelatorioEstoqueScreenProps {
  mudarTela: (tela: Screen) => void;
}

/** Formata o saldo em kg no padrão brasileiro (2 casas, vírgula decimal). */
const formatarPeso = (valor: number): string => (valor || 0).toFixed(2).replace('.', ',');

const RelatorioEstoqueScreen: React.FC<RelatorioEstoqueScreenProps> = ({ mudarTela }) => {
  const { rotulo: rotuloBateria } = useBattery();
  const [relatorio, setRelatorio] = useState<RelatorioEstoque>(() => montarRelatorioEstoque());

  const carregar = useCallback(() => {
    setRelatorio(montarRelatorioEstoque());
  }, []);

  // Recarrega ao voltar para a tela (novas pesagens/lançamentos).
  useFocusEffect(
    useCallback(() => {
      let cancelado = false;
      // Agendado para nunca atualizar o estado durante a renderização.
      Promise.resolve().then(() => {
        if (!cancelado) carregar();
      });
      return () => {
        cancelado = true;
      };
    }, [carregar]),
  );

  const { linhas, total } = relatorio;

  return (
    <View className="flex-1 px-4 flex flex-col">
      <View className="flex flex-row items-center justify-between mb-3 shrink-0">
        <View className="flex flex-row items-center">
          <Pressable onPress={() => mudarTela('home')} className="mr-3 p-1" hitSlop={8}>
            <Icone nome="arrow-left" tamanho={18} cor="#4b5563" />
          </Pressable>
          <Text className="text-sm font-bold text-gray-800">RELATÓRIO DE ESTOQUE</Text>
        </View>
        <Text className="text-xs text-gray-500">
          <Icone nome="battery-full" tamanho={12} cor="#6b7280" /> {rotuloBateria}
        </Text>
      </View>

      <View className="bg-white border border-gray-300 rounded-md overflow-hidden flex-1">
        {/* Cabeçalho das colunas */}
        <View className="flex-row items-center bg-[#1F3B56] px-2 py-2">
          <Text className="flex-1 text-[10px] font-bold text-white">PRODUTO</Text>
          <Text className="w-[56px] text-[10px] font-bold text-white text-right">INICIAL</Text>
          <Text className="w-[56px] text-[10px] font-bold text-white text-right">SAÍDA</Text>
          <Text className="w-[56px] text-[10px] font-bold text-white text-right">ENTRADA</Text>
          <Text className="w-[62px] text-[10px] font-bold text-white text-right">ESTOQUE</Text>
        </View>

        <ScrollView className="flex-1 min-h-0" contentContainerClassName="pb-1" showsVerticalScrollIndicator={false}>
          {linhas.length === 0 ? (
            <View className="p-4 items-center">
              <Icone nome="inbox" tamanho={24} cor="#9ca3af" />
              <Text className="text-[11px] text-gray-400 mt-1">
                Nenhum produto com saldo de estoque
              </Text>
            </View>
          ) : (
            linhas.map((linha) => (
              <View
                key={linha.codigoProduto}
                className="flex-row items-center border-b border-gray-100 px-2 py-1.5"
              >
                <View className="flex-1 pr-1">
                  <Text className="text-[11px] font-bold text-gray-900" numberOfLines={1}>
                    {linha.codigoProduto}
                  </Text>
                  {linha.nomeProduto ? (
                    <Text className="text-[9px] text-gray-500" numberOfLines={1}>
                      {linha.nomeProduto}
                    </Text>
                  ) : null}
                </View>
                <Text className="w-[56px] text-[11px] text-gray-700 text-right">
                  {formatarPeso(linha.inicial)}
                </Text>
                <Text className="w-[56px] text-[11px] text-gray-700 text-right">
                  {formatarPeso(linha.saida)}
                </Text>
                <Text className="w-[56px] text-[11px] text-gray-700 text-right">
                  {formatarPeso(linha.entrada)}
                </Text>
                <Text className="w-[62px] text-[11px] font-bold text-gray-900 text-right">
                  {formatarPeso(linha.estoque)}
                </Text>
              </View>
            ))
          )}
        </ScrollView>

        {/* Total geral (mesma fórmula, somando os produtos) */}
        <View className="flex-row items-center bg-gray-100 border-t-2 border-[#1F3B56] px-2 py-2">
          <Text className="flex-1 text-[10px] font-bold text-gray-700 uppercase">Total</Text>
          <Text className="w-[56px] text-[11px] font-bold text-gray-800 text-right">
            {formatarPeso(total.inicial)}
          </Text>
          <Text className="w-[56px] text-[11px] font-bold text-gray-800 text-right">
            {formatarPeso(total.saida)}
          </Text>
          <Text className="w-[56px] text-[11px] font-bold text-gray-800 text-right">
            {formatarPeso(total.entrada)}
          </Text>
          <Text className="w-[62px] text-[11px] font-bold text-gray-900 text-right">
            {formatarPeso(total.estoque)}
          </Text>
        </View>
      </View>

      <Text className="text-[10px] text-gray-500 mt-3 mb-2 shrink-0">
        Os cálculos de estoque local são considerados apenas baseados no último sincronismo.
      </Text>
    </View>
  );
};

export default RelatorioEstoqueScreen;
