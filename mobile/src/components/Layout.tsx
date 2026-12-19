/**
 * Moldura padrão de tela.
 *
 * Porta RN: no web, o Layout desenhava a moldura de iPhone (375×812) do
 * protótipo; no coletor Android a tela real ocupa tudo — resta o SafeArea
 * com a cor de fundo do app.
 */

import React from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Props {
  children: React.ReactNode;
}

const Layout: React.FC<Props> = ({ children }) => (
  <SafeAreaView className="flex-1 bg-[#F0F2F5]">{children}</SafeAreaView>
);

export default Layout;
