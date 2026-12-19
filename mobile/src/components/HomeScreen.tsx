/**
 * Tela inicial: lista de pedidos (seed do ERP) + grade de atalhos.
 *
 * Porta RN (diff do web):
 * - Os 7 SVGs de ícones importados como `?raw` + dangerouslySetInnerHTML
 *   viram componentes via react-native-svg-transformer (mesmos arquivos .svg
 *   copiados para mobile/assets/icones), com width/height/color explícitos.
 * - `grid grid-cols-3` (com o 7º item em `col-start-2`) vira flex-row
 *   flex-wrap com w-[30%]; o último item centra na própria linha via
 *   ml-auto/mr-auto.
 * - A lista de pedidos vive num ScrollView (flex-1) e a grade fica fixa.
 * - hover:/transition/scale não portam; `active:` mantido.
 */

import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { SvgProps } from 'react-native-svg';
import type { Screen } from '../types';
import { buscarFiltroPesagem, listarPedidosView, type pedidoView } from '../db/repositorios/pedidosView';
import { useBattery } from '../hooks/useBattery';
import Icone from './Icone';
import IconeAuto from '../../assets/icones/auto.svg';
import IconePesa from '../../assets/icones/pesa.svg';
import IconeSinc from '../../assets/icones/sinc.svg';
import IconeList from '../../assets/icones/list.svg';
import IconeGeral from '../../assets/icones/geral.svg';
import IconeBal from '../../assets/icones/bal.svg';
import IconeServ from '../../assets/icones/serv.svg';
import IconeProducao from '../../assets/icones/producao.svg';

interface HomeScreenProps {
  mudarTela: (tela: Screen) => void;
  /** Abre a tela de pesagem já filtrada pelo pedido selecionado */
  iniciarPesagem: (codigo: string) => void;
  autoBalanca: boolean;
  autoScanner: boolean;
  versaoBanco: number;
}

interface ItemMenu {
  icone: React.FC<SvgProps>;
  titulo: string;
  acao?: () => void;
}

const HomeScreen: React.FC<HomeScreenProps> = ({
  mudarTela,
  iniciarPesagem,
  autoBalanca,
  autoScanner,
  versaoBanco,
}) => {
  const { rotulo: rotuloBateria } = useBattery();
  const [pedidos, setPedidos] = useState<pedidoView[]>(() => listarPedidosView(100));
  const [busca, setBusca] = useState('');

  useEffect(() => {
    setPedidos(listarPedidosView(100));
  }, [versaoBanco]);

  const termoBusca = busca.trim().toLocaleLowerCase();
  const pedidosFiltrados = termoBusca
    ? pedidos.filter((item) =>
        [item.PEDIDO, item.CLIENTE, item.OBS1].some((campo) =>
          campo.toLocaleLowerCase().includes(termoBusca),
        ),
      )
    : pedidos;

  // Clica no pedido: aplica o filtro e respeita o modo manual/automático configurado.
  const selecionarPedido = (codigo: string) => {
    const filtro = buscarFiltroPesagem(codigo);
    if (!filtro) return;

    iniciarPesagem(filtro.CODIGO);
    if (!autoBalanca && !autoScanner) mudarTela('pesagem-manual');
  };

  // Logica de direcionamento: so vai para modo manual se balanca E scanner estiverem desautomatizados
  const verificarModoPesagem = () => {
    if (!autoBalanca && !autoScanner) {
      mudarTela('pesagem-manual');
    } else {
      mudarTela('pesagem');
    }
  };

  // Grade de atalhos: 3 por linha (9 botões = 3 linhas completas e alinhadas)
  // Linha 1: Lancamento | Iniciar Pesagem | Relatorios
  // Linha 2: Desossa/Miudos | Produção | Sincronizar
  // Linha 3: Config. Geral | Config. Balanca | Config. Servidor
  const itensMenu: ItemMenu[] = [
    { icone: IconeAuto, titulo: 'Lancamento', acao: () => mudarTela('pesagem-manual') },
    { icone: IconePesa, titulo: 'Iniciar Pesagem', acao: verificarModoPesagem },
    { icone: IconeList, titulo: 'Relatorios', acao: () => mudarTela('relatorios') },
    { icone: IconeAuto, titulo: 'Desossa/Miudos', acao: () => mudarTela('lancamento-desossa-miudos') },
    { icone: IconeProducao, titulo: 'Produção', acao: () => mudarTela('relatorio-producao') },
    { icone: IconeSinc, titulo: 'Sincronizar', acao: () => mudarTela('sincronizacao') },
    { icone: IconeGeral, titulo: 'Config. Geral', acao: () => mudarTela('configuracao') },
    { icone: IconeBal, titulo: 'Config. Balanca', acao: () => mudarTela('config-balanca') },
    { icone: IconeServ, titulo: 'Config. Servidor', acao: () => mudarTela('config-servidor') },
  ];

  return (
    <View className="flex-1 flex flex-col px-4">
      <View className="mb-4">
        <Text className="text-gray-500 text-sm">Dispositivo conectado a balanca</Text>
        <Text className="text-gray-800 font-bold text-sm">App Easily Pesagem</Text>
        <Text className="text-gray-500 text-xs mt-1">
          <Icone nome="battery-full" tamanho={12} cor="#6b7280" /> {rotuloBateria}
        </Text>
      </View>

      <TextInput
        placeholder="Buscar pedido para pesagem..."
        placeholderTextColor="#9ca3af"
        value={busca}
        onChangeText={setBusca}
        className="w-full text-xs p-3 rounded-md border border-gray-300 bg-white mb-4"
      />

      {/* Lista de pedidos */}
      <ScrollView className="flex-1 min-h-0" contentContainerClassName="gap-2 pb-4">
        {pedidosFiltrados.map((item) => (
          <Pressable
            key={item.PEDIDO}
            onPress={() => selecionarPedido(item.PEDIDO)}
            className="bg-white border border-blue-200 rounded-md p-3 flex-row justify-between items-center"
          >
            <View className="min-w-0 flex-1">
              <View className="flex-row justify-between items-center">
                <Text className="font-bold text-sm text-gray-900">{item.PEDIDO}</Text>
                <Text className="text-[10px] font-bold text-gray-700">{item.ANDAMENTO}</Text>
              </View>
              <Text className="text-[10px] text-gray-500">{item.CLIENTE}</Text>
              <Text className="text-[10px] text-gray-500">{item.OBS1}</Text>
              <Text className="text-[10px] text-gray-500">{item.PRODUTOS} produtos</Text>
              <Text className="text-[10px] text-gray-500">{item.DATA}</Text>
            </View>
          </Pressable>
        ))}
        {pedidosFiltrados.length === 0 && (
          <Text className="text-gray-400 text-sm text-center py-8">Nenhum pedido encontrado</Text>
        )}
      </ScrollView>

      {/* Atalho do relatório de estoque: 100% da largura e METADE da altura
          dos atalhos (min-h-[76px] → min-h-[38px]), logo acima da grade. */}
      <Pressable
        onPress={() => mudarTela('relatorio-estoque')}
        className="bg-[#1F3B56] active:bg-gray-800 w-full rounded-md min-h-[38px] px-3 flex-row items-center justify-center gap-2"
      >
        <Icone nome="box" tamanho={16} cor="#FFFFFF" />
        <Text className="text-[10px] font-bold uppercase leading-4 text-white text-center">
          Relatório de Estoque
        </Text>
      </Pressable>

      {/* Grade de atalhos: 3 por linha. Com 9 botões fecha 3 linhas — todos
          ficam alinhados (sem o item solto centralizado do layout antigo). */}
      <View className="flex-row flex-wrap gap-3 mt-auto pt-3 pb-4">
        {itensMenu.map((item) => (
          <Pressable
            key={item.titulo}
            onPress={item.acao}
            className="bg-[#1F3B56] active:bg-gray-800 w-[30%] rounded-md min-h-[76px] px-1 py-3 flex flex-col items-center justify-center gap-1.5"
          >
            {React.createElement(item.icone, { width: 32, height: 32, color: '#FFFFFF' })}
            <Text className="text-[10px] font-bold uppercase leading-4 text-white text-center">
              {item.titulo}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
};

export default HomeScreen;
