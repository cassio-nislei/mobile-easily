/**
 * Tela de gate: enquanto o banco inicializa (ou falha), nenhuma rota é
 * liberada. Porta do bloco `statusBanco !== 'pronto'` do App.tsx web.
 *
 * Porta RN: `fa-spinner fa-spin` vira ActivityIndicator e o
 * `window.location.reload()` do botão vira tentarNovamente() (reexecuta a
 * inicialização — initDatabase é idempotente).
 */

import React from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import Icone from './Icone';

export default function TelaBanco() {
  const { statusBanco, erroBanco, tentarNovamente } = useApp();

  return (
    <View className="flex-1 items-center justify-center bg-[#F0F2F5] px-4">
      {statusBanco === 'iniciando' ? (
        <View className="items-center">
          <Icone nome="database" tamanho={36} />
          <View className="h-6" />
          <ActivityIndicator size="large" color="#6A8296" />
          <View className="h-6" />
          <Text className="text-sm font-bold text-gray-700">Iniciando banco de dados local...</Text>
          <Text className="text-xs text-gray-500 mt-1">SQLite embarcado (expo-sqlite)</Text>
        </View>
      ) : (
        <View className="items-center">
          <Icone nome="exclamation-triangle" tamanho={36} cor="#dc2626" />
          <View className="h-4" />
          <Text className="text-sm font-bold text-gray-700">Falha ao iniciar o banco de dados</Text>
          <Text className="text-xs text-gray-500 mb-4 mt-1 text-center">{erroBanco}</Text>
          <Pressable
            onPress={tentarNovamente}
            className="bg-[#1F3B56] py-3 px-6 rounded-md active:bg-gray-800"
          >
            <Text className="text-white font-bold uppercase text-sm">Tentar Novamente</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
