/**
 * Config. Gerais: modo de operação + parâmetros do código de barras.
 *
 * Porta RN (diff do web):
 * - Toggles custom em CSS puro (`:checked` no index.css) viram Switch nativo
 *   com trackColor #1F3B56 (mesma cor do web).
 * - `grid grid-cols-2` (com col-span-2) vira flex-row flex-wrap + w-[48%]/w-full.
 * - input number vira TextInput keyboardType="number-pad".
 */

import React, { useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import type { Screen } from '../types';
import {
  CHAVES,
  obterValor,
  PADROES_GERAL,
  salvarConfigGeral,
  type TabelaLancamento,
} from '../db/repositorios/configuracoes';
import Icone from './Icone';

interface ConfigGeralScreenProps {
  mudarTela: (tela: Screen) => void;
  autoBalanca: boolean;
  autoScanner: boolean;
  onAutoBalancaChange: (valor: boolean) => void;
  onAutoScannerChange: (valor: boolean) => void;
  /** Tabela de lançamento de produção escolhida (desossa ou miudos). */
  tabelaLancamento: TabelaLancamento;
  onTabelaLancamentoChange: (valor: TabelaLancamento) => void;
}

const ConfigGeralScreen: React.FC<ConfigGeralScreenProps> = ({
  mudarTela,
  autoBalanca,
  autoScanner,
  onAutoBalancaChange,
  onAutoScannerChange,
  tabelaLancamento,
  onTabelaLancamentoChange,
}) => {
  // Parâmetros do código de barras — carregados do banco local
  const [tamanhoCodigo, setTamanhoCodigo] = useState<string>(() =>
    obterValor(CHAVES.tamanhoCodigo, PADROES_GERAL.tamanhoCodigo),
  );
  const [posicaoProduto, setPosicaoProduto] = useState<string>(() =>
    obterValor(CHAVES.posicaoProduto, PADROES_GERAL.posicaoProduto),
  );
  const [posicaoQtde, setPosicaoQtde] = useState<string>(() =>
    obterValor(CHAVES.posicaoQtde, PADROES_GERAL.posicaoQtde),
  );

  const salvar = () => {
    salvarConfigGeral({
      autoBalanca,
      autoScanner,
      tamanhoCodigo,
      posicaoProduto,
      posicaoQtde,
      tabelaLancamento,
    });
    mudarTela('home');
  };

  return (
    <View className="flex-1 px-4">
      <View className="flex flex-row items-center mb-4">
        <Pressable onPress={() => mudarTela('home')} className="mr-4 p-1" hitSlop={8}>
          <Icone nome="arrow-left" tamanho={22} cor="#4b5563" />
        </Pressable>
        <Text className="text-lg font-bold text-gray-800">CONFIG. GERAIS</Text>
      </View>

      <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
        <Text className="font-bold text-sm text-gray-700 mb-3 border-b border-gray-200 pb-2">
          Modo de Operação
        </Text>
        <View className="flex flex-row justify-between items-center mb-3">
          <Text className="text-sm text-gray-700">Automático para Balança</Text>
          <Switch
            value={autoBalanca}
            onValueChange={onAutoBalancaChange}
            trackColor={{ false: '#d1d5db', true: '#1F3B56' }}
            thumbColor="#FFFFFF"
          />
        </View>
        <View className="flex flex-row justify-between items-center">
          <Text className="text-sm text-gray-700">Automático para Scanner</Text>
          <Switch
            value={autoScanner}
            onValueChange={onAutoScannerChange}
            trackColor={{ false: '#d1d5db', true: '#1F3B56' }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
        <Text className="font-bold text-sm text-gray-700 mb-3 border-b border-gray-200 pb-2">
          Lançamento de Produção
        </Text>
        <Text className="text-xs text-gray-500 mb-2">
          Tabela usada na tela de Desossa/Miúdos. A escolha fica salva e é restaurada
          na próxima abertura do app.
        </Text>
        <View className="flex-row bg-gray-200 rounded-md p-1">
          <Pressable
            onPress={() => onTabelaLancamentoChange('desossa')}
            disabled={tabelaLancamento === 'desossa'}
            accessibilityRole="button"
            accessibilityLabel="Usar tabela DESOSSA nos lançamentos"
            className={`flex-1 py-2 rounded-md items-center justify-center ${
              tabelaLancamento === 'desossa' ? 'bg-green-600 shadow-sm' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-xs font-bold uppercase ${
                tabelaLancamento === 'desossa' ? 'text-white' : 'text-gray-600'
              }`}
            >
              Desossa
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onTabelaLancamentoChange('miudos')}
            disabled={tabelaLancamento === 'miudos'}
            accessibilityRole="button"
            accessibilityLabel="Usar tabela MIÚDOS nos lançamentos"
            className={`flex-1 py-2 rounded-md items-center justify-center ${
              tabelaLancamento === 'miudos' ? 'bg-orange-500 shadow-sm' : 'bg-transparent'
            }`}
          >
            <Text
              className={`text-xs font-bold uppercase ${
                tabelaLancamento === 'miudos' ? 'text-white' : 'text-gray-600'
              }`}
            >
              Miúdos
            </Text>
          </Pressable>
        </View>
        <Text className="text-[10px] text-gray-500 mt-2">
          Tabela ativa:{' '}
          <Text className="font-bold text-gray-700">
            {tabelaLancamento === 'desossa' ? 'DESOSSA' : 'MIÚDOS'}
          </Text>
        </Text>
      </View>

      <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
        <Text className="font-bold text-sm text-gray-700 mb-2 border-b border-gray-200 pb-2">
          Parâmetros do Código de Barras
        </Text>
        <View className="flex-row flex-wrap gap-3 mt-2">
          <View className="w-full">
            <Text className="text-xs font-bold text-gray-700 mb-1">Tamanho total do código</Text>
            <TextInput
              keyboardType="number-pad"
              value={tamanhoCodigo}
              onChangeText={setTamanhoCodigo}
              className="w-full border border-gray-300 rounded p-2 text-sm bg-white text-gray-900"
            />
          </View>
          <View className="w-[48%]">
            <Text className="text-xs font-bold text-gray-700 mb-1">Posição Produto</Text>
            <TextInput
              placeholder="Ex: 1-6"
              placeholderTextColor="#9ca3af"
              value={posicaoProduto}
              onChangeText={setPosicaoProduto}
              className="w-full border border-gray-300 rounded p-2 text-sm bg-white text-gray-900"
            />
          </View>
          <View className="w-[48%]">
            <Text className="text-xs font-bold text-gray-700 mb-1">Posição Qtde.</Text>
            <TextInput
              placeholder="Ex: 7-9"
              placeholderTextColor="#9ca3af"
              value={posicaoQtde}
              onChangeText={setPosicaoQtde}
              className="w-full border border-gray-300 rounded p-2 text-sm bg-white text-gray-900"
            />
          </View>
        </View>
      </View>

      <Pressable
        onPress={salvar}
        className="w-full bg-[#1F3B56] active:bg-gray-800 py-3 rounded-md mt-2"
      >
        <Text className="text-white font-bold uppercase text-sm text-center">Salvar</Text>
      </Pressable>
    </View>
  );
};

export default ConfigGeralScreen;
