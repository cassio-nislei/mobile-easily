/**
 * Config. Servidor: credenciais da API + sincronismo em background.
 *
 * Porta RN (diff do web):
 * - Olho mostrar/ocultar token: botão absoluto sobre o input vira Pressable
 *   posicionado (absolute right-3) dentro de um View relativo.
 * - `fa-spinner fa-spin` vira ActivityIndicator inline no botão de teste.
 * - classesBotaoTeste mantém os 4 literais completos (hover/transition
 *   removidos — não portam); cobertos pelo safelist do tailwind.config.js.
 * - Toggle → Switch; select → Picker.
 * - Ref `timers` do web era código morto (nunca populado) — não portado.
 */

import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import type { Screen } from '../types';
import {
  ConfigServidorDados,
  carregarConfigServidor,
  salvarConfigServidor,
} from '../db/repositorios/configuracoes';
import { useConnection } from '../hooks/useConnection';
import Icone from './Icone';

interface ConfigServidorScreenProps {
  mudarTela: (tela: Screen) => void;
}

const ConfigServidorScreen: React.FC<ConfigServidorScreenProps> = ({ mudarTela }) => {
  const [dados, setDados] = useState<ConfigServidorDados>(() => carregarConfigServidor());
  const [mostrarToken, setMostrarToken] = useState(false);
  const { estado: testeEstado, testar: testarConexao } = useConnection();

  const atualizar = <K extends keyof ConfigServidorDados>(
    campo: K,
    valor: ConfigServidorDados[K],
  ) => {
    setDados((anterior) => ({ ...anterior, [campo]: valor }));
  };

  const salvar = () => {
    salvarConfigServidor(dados);
    mudarTela('home');
  };

  const classesBotaoTeste =
    testeEstado.status === 'sucesso'
      ? 'w-full border border-green-600 text-green-600 font-bold py-2 rounded-md text-xs mt-1'
      : testeEstado.status === 'erro'
        ? 'w-full border border-red-600 text-red-600 font-bold py-2 rounded-md text-xs mt-1'
        : testeEstado.status === 'testando'
          ? 'w-full border border-[#1F3B56] text-gray-600 font-bold py-2 rounded-md text-xs mt-1'
          : 'w-full border border-[#1F3B56] text-[#1F3B56] font-bold py-2 rounded-md text-xs mt-1';

  return (
    <View className="flex-1 px-4">
      <View className="flex flex-row items-center mb-4">
        <Pressable onPress={() => mudarTela('home')} className="mr-4 p-1" hitSlop={8}>
          <Icone nome="arrow-left" tamanho={22} cor="#4b5563" />
        </Pressable>
        <Text className="text-lg font-bold text-gray-800 uppercase">Config. Servidor</Text>
      </View>

      <ScrollView className="flex-1" contentContainerClassName="pb-6" showsVerticalScrollIndicator={false}>
        <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
          <Text className="font-bold text-sm text-gray-800 mb-3 border-b border-gray-200 pb-2">
            <Icone nome="cloud" tamanho={14} cor="#3b82f6" /> Credenciais da API
          </Text>
          <View className="mb-3">
            <Text className="text-xs font-bold text-gray-700 mb-1">
              URL Base (Endereço do Servidor)
            </Text>
            <TextInput
              placeholder="https://api.meusistema.com.br"
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              value={dados.url}
              onChangeText={(v) => atualizar('url', v)}
              className="w-full border border-gray-300 rounded p-2 text-xs bg-white text-gray-900"
            />
          </View>
          <View className="mb-3">
            <Text className="text-xs font-bold text-gray-700 mb-1">
              Token de Autenticação (X-API-Key)
            </Text>
            <View className="relative">
              <TextInput
                secureTextEntry={!mostrarToken}
                value={dados.token}
                onChangeText={(v) => atualizar('token', v)}
                placeholder="Insira o Bearer Token"
                placeholderTextColor="#9ca3af"
                className="w-full border border-gray-300 rounded p-2 pr-10 text-xs bg-white text-gray-900"
              />
              <Pressable
                onPress={() => setMostrarToken(!mostrarToken)}
                className="absolute right-3 top-2.5"
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={mostrarToken ? 'Ocultar token' : 'Mostrar token'}
                accessibilityHint="Alterna a exibição do token de autenticação"
              >
                <Icone nome={mostrarToken ? 'eye-slash' : 'eye'} tamanho={14} cor="#9ca3af" />
              </Pressable>
            </View>
          </View>
          <Pressable
            onPress={() => testarConexao(dados)}
            disabled={testeEstado.status === 'testando'}
            className={classesBotaoTeste}
          >
            {testeEstado.status === 'testando' && (
              <View className="flex-row items-center justify-center gap-1">
                <ActivityIndicator size="small" color="#4b5563" />
                <Text className="text-xs font-bold">Conectando...</Text>
              </View>
            )}
            {testeEstado.status === 'sucesso' && (
              <View className="flex-row items-center justify-center gap-1">
                <Icone nome="check" tamanho={12} cor="#16a34a" />
                <Text className="text-xs font-bold">Sucesso! Conectado ({testeEstado.latencyMs}ms)</Text>
              </View>
            )}
            {testeEstado.status === 'erro' && (
              <View className="flex-row items-center justify-center gap-1">
                <Icone nome="times" tamanho={12} cor="#dc2626" />
                <Text className="text-xs font-bold">
                  Falha: {testeEstado.erro ?? 'Verifique URL e token'}
                </Text>
              </View>
            )}
            {testeEstado.status === 'idle' && (
              <View className="flex-row items-center justify-center gap-1">
                <Icone nome="wifi" tamanho={12} />
                <Text className="text-xs font-bold">Testar Conexão</Text>
              </View>
            )}
          </Pressable>
        </View>

        <View className="bg-white p-4 rounded-md border border-gray-300 mb-4">
          <Text className="font-bold text-sm text-gray-800 mb-3 border-b border-gray-200 pb-2">
            <Icone nome="sync-alt" tamanho={14} cor="#16a34a" /> Sincronismo em Background
          </Text>
          <View className="flex flex-row justify-between items-center mb-3">
            <Text className="text-sm text-gray-700">Sincronização Automática</Text>
            <Switch
              value={dados.sincronizacaoAuto}
              onValueChange={(v) => atualizar('sincronizacaoAuto', v)}
              trackColor={{ false: '#d1d5db', true: '#1F3B56' }}
              thumbColor="#FFFFFF"
              accessibilityLabel="Sincronização Automática"
              accessibilityHint="Ativa o envio periódico das pesagens ao servidor"
            />
          </View>
          <View className="mb-3">
            <Text className="text-xs font-bold text-gray-700 mb-1">Intervalo de Envio/Recebimento</Text>
            <View className="border border-gray-300 rounded bg-white">
              <Picker
                selectedValue={dados.sincronizacaoIntervalo}
                onValueChange={(v) => atualizar('sincronizacaoIntervalo', v)}
                style={{ fontSize: 12 }}
              >
                <Picker.Item label="A cada 5 minutos" value="A cada 5 minutos" />
                <Picker.Item label="A cada 15 minutos" value="A cada 15 minutos" />
                <Picker.Item label="A cada 1 hora" value="A cada 1 hora" />
              </Picker>
            </View>
          </View>
        </View>

        <Pressable
          onPress={salvar}
          className="w-full bg-[#1F3B56] active:bg-gray-800 py-3 rounded-md mt-2"
        >
          <Text className="text-white font-bold uppercase text-sm text-center">
            Salvar Parâmetros
          </Text>
        </Pressable>
      </ScrollView>
    </View>
  );
};

export default ConfigServidorScreen;
