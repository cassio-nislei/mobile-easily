/**
 * Relatórios: lista de pedidos com pesagens efetuadas e atalho para o detalhado.
 *
 * Porta RN (diff do web):
 * - `<input type=radio>` não existe em RN → Pressable + ícone FA5
 *   `check-circle` (solid, selecionado) / `circle` (regular, contornado).
 * - `fa-spinner fa-spin` → ActivityIndicator; `space-y-2` → gap-2 (via
 *   contentContainerClassName do ScrollView).
 * - shadow/hover removidos; inputs de filtro → TextInput.
 * - A importação `{ dataApi, embarqueApi } from '../api'` funcionava no web por
 *   um acidente do Vite (o barrel nunca exportou esses namespaces) e aqui é
 *   intencional: o index.ts do mobile os exporta de fato.
 */

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { Screen } from '../types';
import { listarPedidos } from '../db/repositorios/pedidos';
import { buscarClientePorCodigo } from '../db/repositorios/clientes';
import { listarEmbarques } from '../db/repositorios/embarques';
import { formatarDataISO } from '../utils/datasProducao';
import Icone from './Icone';

interface RelatoriosScreenProps {
  mudarTela: (tela: Screen, codigoPedido?: string) => void;
}

interface RelatorioItem {
  codigo: string;
  data: string;
  cliente: string;
  qtdProdutos: number;
  totalKg: number;
}

const formatarPeso = (valor: number) => `${valor.toFixed(2).replace('.', ',')} kg`;

const formatarData = formatarDataISO;

const RelatoriosScreen: React.FC<RelatoriosScreenProps> = ({ mudarTela }) => {
  const [relatorios, setRelatorios] = useState<RelatorioItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [filtroLote, setFiltroLote] = useState('');
  const [filtroData, setFiltroData] = useState('');

  // Agrega o espelho local em uma leitura, evitando N+1 chamadas remotas.
  const carregarDados = () => {
    setCarregando(true);
    setErro(null);
    try {
      const pedidos = listarPedidos(1000);
      const embarques = listarEmbarques(10000);
      const totaisPorPedido = new Map<string, { qtdProdutos: number; totalKg: number }>();

      for (const embarque of embarques) {
        const codigoPedido = embarque.CODPEDIDO ?? embarque.ROMANEIO ?? '';
        if (!codigoPedido) continue;
        const atual = totaisPorPedido.get(codigoPedido) ?? { qtdProdutos: 0, totalKg: 0 };
        atual.qtdProdutos += embarque.QTDEPC ?? 0;
        atual.totalKg += embarque.QTDEKG ?? 0;
        totaisPorPedido.set(codigoPedido, atual);
      }

      setRelatorios(
        pedidos.map((pedido) => {
          const total = totaisPorPedido.get(pedido.CODIGO) ?? { qtdProdutos: 0, totalKg: 0 };
          const cliente = pedido.CODCLIENTE ? buscarClientePorCodigo(pedido.CODCLIENTE) : null;
          return {
            codigo: pedido.CODIGO,
            data: pedido.DATA ? formatarData(pedido.DATA) : '',
            cliente: cliente?.APELIDO || cliente?.NOME || pedido.CODCLIENTE || '—',
            qtdProdutos: total.qtdProdutos,
            totalKg: total.totalKg,
          };
        }),
      );
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Erro ao carregar relatórios locais';
      console.error('Erro ao carregar relatórios:', error);
      setRelatorios([]);
      setErro(mensagem);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarDados();
  }, []);

  const relatoriosFiltrados = relatorios.filter((r) => {
    const matchLote = !filtroLote || r.codigo.toLowerCase().includes(filtroLote.toLowerCase());
    const matchData = !filtroData || r.data.includes(filtroData);
    return matchLote && matchData;
  });

  return (
    <View className="flex-1 px-4 flex flex-col">
      <View className="flex flex-row items-center mb-4 shrink-0">
        <Pressable onPress={() => mudarTela('home')} className="mr-4 p-1" hitSlop={8}>
          <Icone nome="arrow-left" tamanho={22} cor="#4b5563" />
        </Pressable>
        <Text className="text-lg font-bold text-gray-800">RELATÓRIOS</Text>
      </View>

      <Text className="text-sm font-bold text-gray-800 mb-1 shrink-0">Pesagens efetuadas</Text>
      <Text className="text-[10px] text-gray-500 mb-3 shrink-0">
        Escolha qual relatório deseja abrir em detalhes
      </Text>

      {carregando && (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#1F3B56" />
        </View>
      )}

      {!carregando && erro && (
        <View className="flex-1 items-center justify-center px-4">
          <Icone nome="exclamation-triangle" tamanho={32} cor="#dc2626" />
          <Text className="text-sm font-bold text-gray-700 mt-3 text-center">
            Não foi possível carregar os relatórios locais
          </Text>
          <Text className="text-xs text-gray-500 mt-1 mb-4 text-center">{erro}</Text>
          <Pressable
            onPress={carregarDados}
            className="bg-[#1F3B56] active:bg-gray-800 px-5 py-3 rounded-md"
          >
            <Text className="text-white text-xs font-bold uppercase">Tentar novamente</Text>
          </Pressable>
        </View>
      )}

      {!carregando && !erro && (
        <>
          <View className="flex-row gap-2 mb-4 shrink-0">
            <TextInput
              placeholder="Filtrar pedido"
              placeholderTextColor="#9ca3af"
              value={filtroLote}
              onChangeText={setFiltroLote}
              className="flex-1 border border-gray-300 p-2 rounded text-xs bg-white text-gray-900"
            />
            <TextInput
              placeholder="Data"
              placeholderTextColor="#9ca3af"
              value={filtroData}
              onChangeText={setFiltroData}
              className="flex-1 border border-gray-300 p-2 rounded text-xs bg-white text-gray-900"
            />
          </View>

          <ScrollView
            className="flex-1 min-h-0"
            contentContainerClassName="gap-2 pb-4"
            showsVerticalScrollIndicator={false}
          >
            {relatoriosFiltrados.length === 0 ? (
              <View className="flex-1 flex flex-col items-center justify-center py-8">
                <Icone nome="inbox" tamanho={32} cor="#9ca3af" />
                <Text className="text-sm text-gray-400 mt-2">Nenhum relatório encontrado</Text>
              </View>
            ) : (
              relatoriosFiltrados.map((rel) => (
                <View
                  key={rel.codigo}
                  className="bg-white border border-gray-300 rounded-md p-3"
                >
                  <View className="flex flex-row justify-between items-start mb-1">
                    <Text className="text-xs text-gray-800 font-bold">{rel.data}</Text>
                    {/* Radio do web → Pressable + ícone (solid/regular) */}
                    <Pressable
                      onPress={() => setSelecionado(rel.codigo)}
                      hitSlop={8}
                      accessibilityRole="radio"
                      accessibilityLabel={`Selecionar relatório ${rel.codigo}`}
                      accessibilityState={{ checked: selecionado === rel.codigo }}
                    >
                      <Icone
                        nome={selecionado === rel.codigo ? 'check-circle' : 'circle'}
                        tamanho={20}
                        cor="#1F3B56"
                        regular={selecionado !== rel.codigo}
                      />
                    </Pressable>
                  </View>
                  <Text className="text-xs text-gray-600">{rel.cliente}</Text>
                  <Text className="text-xs text-gray-600">{rel.qtdProdutos} produto(s)</Text>
                  <Text className="text-xs text-gray-600 mb-2">Pedido: {rel.codigo}</Text>
                  <View className="flex-row justify-between items-center mt-2 border-t border-gray-200 pt-2">
                    <Pressable
                      onPress={() => {
                        setSelecionado(rel.codigo);
                        mudarTela('relatorio-detalhado', rel.codigo);
                      }}
                      className="bg-[#6A8296] active:bg-[#5a7089] px-2 py-1 rounded-full"
                    >
                      <Text className="text-white text-[10px]">Detalhado</Text>
                    </Pressable>
                    <Text className="text-xs font-bold text-gray-800">
                      (Total {formatarPeso(rel.totalKg)})
                    </Text>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </>
      )}
    </View>
  );
};

export default RelatoriosScreen;
