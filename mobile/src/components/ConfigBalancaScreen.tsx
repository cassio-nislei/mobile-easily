/**
 * Configuração da Balança: Bluetooth, Wi-Fi, parâmetros de pesagem e display.
 *
 * Porta RN (diff do web):
 * - 6 `<select>` viram Picker nativo (valor = label, igual ao web onde o
 *   value do option era o próprio texto).
 * - 4 toggles CSS (`:checked`) viram Switch (trackColor #1F3B56).
 * - input password → secureTextEntry; input number → number-pad.
 * - Tela longa → ScrollView.
 */

import React, { useState } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import type { Screen } from '../types';
import {
  carregarConfigBalanca,
  salvarConfigBalanca,
  ConfigBalancaDados,
} from '../db/repositorios/configuracoes';
import Icone from './Icone';

interface ConfigBalancaScreenProps {
  mudarTela: (tela: Screen) => void;
}

const ConfigBalancaScreen: React.FC<ConfigBalancaScreenProps> = ({ mudarTela }) => {
  // Todos os campos carregados do banco local (ou padrões do protótipo)
  const [dados, setDados] = useState<ConfigBalancaDados>(() => carregarConfigBalanca());

  const atualizar = <K extends keyof ConfigBalancaDados>(
    campo: K,
    valor: ConfigBalancaDados[K],
  ) => {
    setDados((anterior) => ({ ...anterior, [campo]: valor }));
  };

  const salvar = () => {
    salvarConfigBalanca(dados);
    mudarTela('home');
  };

  return (
    <View className="flex-1 px-4">
      <View className="flex flex-row items-center mb-4">
        <Pressable onPress={() => mudarTela('home')} className="mr-4 p-1" hitSlop={8}>
          <Icone nome="arrow-left" tamanho={22} cor="#4b5563" />
        </Pressable>
        <Text className="text-lg font-bold text-gray-800 uppercase">Configuração Balança</Text>
      </View>

      <ScrollView className="flex-1" contentContainerClassName="pb-6" showsVerticalScrollIndicator={false}>
        {/* Comunicação Bluetooth (C06) */}
        <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
          <Text className="font-bold text-sm text-gray-800 mb-3 border-b border-gray-200 pb-2">
            <Icone nome="bluetooth" tamanho={14} cor="#2563eb" marca /> Comunicação Bluetooth
          </Text>

          <View className="flex flex-row justify-between items-center mb-3">
            <Text className="text-sm text-gray-700">App MGR Mobile</Text>
            <Switch
              value={dados.btAppMgr}
              onValueChange={(v) => atualizar('btAppMgr', v)}
              trackColor={{ false: '#d1d5db', true: '#1F3B56' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View className="mb-3">
            <View className="flex flex-row justify-between items-center mb-1">
              <Text className="text-sm text-gray-700">Leitor de Brinco 1 (Ltr1)</Text>
              <Switch
                value={dados.btLeitorBrinco}
                onValueChange={(v) => atualizar('btLeitorBrinco', v)}
                trackColor={{ false: '#d1d5db', true: '#1F3B56' }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View className="border border-gray-300 rounded bg-gray-50">
              <Picker
                selectedValue={dados.btProtocoloBrinco}
                onValueChange={(v) => atualizar('btProtocoloBrinco', v)}
                style={{ fontSize: 12 }}
              >
                <Picker.Item label="Prot 1 - AllFlex RS420" value="Prot 1 - AllFlex RS420" />
                <Picker.Item label="Prot 2 - AllFlex RS340" value="Prot 2 - AllFlex RS340" />
                <Picker.Item label="Prot 3 - Tru-Test XRS2" value="Prot 3 - Tru-Test XRS2" />
                <Picker.Item label="Prot 5 - Gallagher" value="Prot 5 - Gallagher" />
              </Picker>
            </View>
          </View>

          <View className="mt-3 pt-3 border-t border-gray-100">
            <Text className="text-[10px] text-gray-500 uppercase">Endereço MAC da Balança</Text>
            <Text className="text-xs font-bold text-gray-800" style={{ fontFamily: 'monospace' }}>
              {dados.macBalanca}
            </Text>
          </View>
        </View>

        {/* Comunicação Wi-Fi / Rede (Estudo Frontend) */}
        <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
          <Text className="font-bold text-sm text-gray-800 mb-3 border-b border-gray-200 pb-2">
            <Icone nome="wifi" tamanho={14} cor="#16a34a" /> Comunicação Wi-Fi
          </Text>
          <View className="flex flex-row justify-between items-center mb-3">
            <Text className="text-sm text-gray-700">Módulo Wi-Fi</Text>
            <Switch
              value={dados.wifiModulo}
              onValueChange={(v) => atualizar('wifiModulo', v)}
              trackColor={{ false: '#d1d5db', true: '#1F3B56' }}
              thumbColor="#FFFFFF"
            />
          </View>
          <View className="gap-2">
            <TextInput
              placeholder="SSID da Rede"
              placeholderTextColor="#9ca3af"
              value={dados.wifiSsid}
              onChangeText={(v) => atualizar('wifiSsid', v)}
              className="w-full border border-gray-300 rounded p-2 text-xs bg-white text-gray-900"
            />
            <TextInput
              placeholder="Senha"
              placeholderTextColor="#9ca3af"
              value={dados.wifiSenha}
              onChangeText={(v) => atualizar('wifiSenha', v)}
              secureTextEntry
              className="w-full border border-gray-300 rounded p-2 text-xs bg-white text-gray-900"
            />
          </View>
        </View>

        {/* Parâmetros de Pesagem (C01, C02, C80) */}
        <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
          <Text className="font-bold text-sm text-gray-800 mb-3 border-b border-gray-200 pb-2">
            <Icone nome="weight" tamanho={14} cor="#4b5563" /> Parâmetros de Pesagem
          </Text>

          <View className="mb-3">
            <Text className="text-xs font-bold text-gray-700 mb-1">Divisão / Casas Decimais</Text>
            <View className="border border-gray-300 rounded bg-white">
              <Picker
                selectedValue={dados.divisao}
                onValueChange={(v) => atualizar('divisao', v)}
                style={{ fontSize: 12 }}
              >
                <Picker.Item label="0,1 kg (0 a 500kg)" value="0,1 kg (0 a 500kg)" />
                <Picker.Item label="0,5 kg (0 a 499,5kg)" value="0,5 kg (0 a 499,5kg)" />
                <Picker.Item label="1,0 kg (500 a 1999kg)" value="1,0 kg (500 a 1999kg)" />
                <Picker.Item label="2,0 kg (2000 a 3000kg)" value="2,0 kg (2000 a 3000kg)" />
              </Picker>
            </View>
          </View>

          <View className="flex-row flex-wrap gap-3 mb-3">
            <View className="w-[48%]">
              <Text className="text-xs font-bold text-gray-700 mb-1">Filtro Digital (C01)</Text>
              <View className="border border-gray-300 rounded bg-white">
                <Picker
                  selectedValue={dados.filtroDigital}
                  onValueChange={(v) => atualizar('filtroDigital', v)}
                  style={{ fontSize: 12 }}
                >
                  <Picker.Item label="1 (Mínimo)" value="1 (Mínimo)" />
                  <Picker.Item label="3" value="3" />
                  <Picker.Item label="6 (Máximo)" value="6 (Máximo)" />
                  <Picker.Item label="A1" value="A1" />
                </Picker>
              </View>
            </View>
            <View className="w-[48%]">
              <Text className="text-xs font-bold text-gray-700 mb-1">Filtro Estatístico (C02)</Text>
              <View className="border border-gray-300 rounded bg-white">
                <Picker
                  selectedValue={dados.filtroEstatistico}
                  onValueChange={(v) => atualizar('filtroEstatistico', v)}
                  style={{ fontSize: 12 }}
                >
                  <Picker.Item label="Desligado" value="Desligado" />
                  <Picker.Item label="10 Amostras" value="10 Amostras" />
                  <Picker.Item label="20 Amostras" value="20 Amostras" />
                </Picker>
              </View>
            </View>
          </View>

          <View className="mb-3 pt-2 border-t border-gray-100">
            <View className="flex flex-row justify-between items-center mb-2">
              <Text className="text-sm font-bold text-gray-700">Pesagem Automática (C80)</Text>
              <Switch
                value={dados.pesagemAutomatica}
                onValueChange={(v) => atualizar('pesagemAutomatica', v)}
                trackColor={{ false: '#d1d5db', true: '#1F3B56' }}
                thumbColor="#FFFFFF"
              />
            </View>
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Text className="text-[10px] text-gray-500 mb-1">Peso Mín. (C80B)</Text>
                <TextInput
                  keyboardType="number-pad"
                  value={dados.pesoMinimo}
                  onChangeText={(v) => atualizar('pesoMinimo', v)}
                  className="w-full border border-gray-300 rounded p-2 text-xs bg-white text-gray-900"
                />
              </View>
              <View className="flex-1">
                <Text className="text-[10px] text-gray-500 mb-1">Tempo de Avaliação</Text>
                <TextInput
                  value={dados.tempoAvaliacao}
                  onChangeText={(v) => atualizar('tempoAvaliacao', v)}
                  className="w-full border border-gray-300 rounded p-2 text-xs bg-white text-gray-900"
                />
              </View>
            </View>
          </View>
        </View>

        {/* Display e Sistema (C08, C09, C10) */}
        <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
          <Text className="font-bold text-sm text-gray-800 mb-3 border-b border-gray-200 pb-2">
            <Icone nome="desktop" tamanho={14} cor="#4b5563" /> Sistema e Display
          </Text>
          <View className="flex-row flex-wrap gap-3">
            <View className="w-[48%]">
              <Text className="text-xs font-bold text-gray-700 mb-1">Tempo Congela (C09)</Text>
              <View className="border border-gray-300 rounded bg-white">
                <Picker
                  selectedValue={dados.tempoCongela}
                  onValueChange={(v) => atualizar('tempoCongela', v)}
                  style={{ fontSize: 12 }}
                >
                  <Picker.Item label="Desligado" value="Desligado" />
                  <Picker.Item label="3 Segundos" value="3 Segundos" />
                  <Picker.Item label="5 Segundos" value="5 Segundos" />
                  <Picker.Item label="60 Segundos" value="60 Segundos" />
                </Picker>
              </View>
            </View>
            <View className="w-[48%]">
              <Text className="text-xs font-bold text-gray-700 mb-1">Auto Desliga (C08)</Text>
              <View className="border border-gray-300 rounded bg-white">
                <Picker
                  selectedValue={dados.autoDesliga}
                  onValueChange={(v) => atualizar('autoDesliga', v)}
                  style={{ fontSize: 12 }}
                >
                  <Picker.Item label="Desativado" value="Desativado" />
                  <Picker.Item label="5 Minutos" value="5 Minutos" />
                  <Picker.Item label="15 Minutos" value="15 Minutos" />
                </Picker>
              </View>
            </View>
          </View>
        </View>

        <Pressable
          onPress={salvar}
          className="w-full bg-[#1F3B56] active:bg-gray-800 py-3 rounded-md mt-2"
        >
          <Text className="text-white font-bold uppercase text-sm text-center">
            Salvar Parâmetros Balança
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
};

export default ConfigBalancaScreen;
