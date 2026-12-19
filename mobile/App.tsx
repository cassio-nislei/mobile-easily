/**
 * Raiz do App Easily Pesagem (React Native / Expo).
 *
 * Porta RN do App.tsx web: o gate de inicialização do banco virou componente
 * TelaBanco (com tentarNovamente no lugar do window.location.reload), a
 * troca de telas via state virou React Navigation e o estado compartilhado
 * migrou para o AppContext.
 */

import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// Passo 5 da instalação do NativeWind v4: sem este import o global.css
// (input do withNativeWind no metro.config.js) nunca entra no grafo de
// módulos — os className das telas não virariam estilo em runtime.
import './global.css';
import TelaBanco from './src/components/TelaBanco';
import AppProvider, { useApp } from './src/context/AppContext';
import Navegacao from './src/navigation/Navegacao';

// Enquanto o banco inicializa (ou falha), mostra a tela dedicada;
// com o banco pronto, libera a navegação completa.
function ConteudoApp() {
  const { statusBanco } = useApp();
  if (statusBanco !== 'pronto') {
    return <TelaBanco />;
  }
  return <Navegacao />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      {/* SDK 57: expo-status-bar não tem mais backgroundColor (edge-to-edge) —
          o fundo #F0F2F5 do SafeAreaView cobre a área do status bar */}
      <StatusBar style="dark" />
      <AppProvider>
        <ConteudoApp />
      </AppProvider>
    </SafeAreaProvider>
  );
}
