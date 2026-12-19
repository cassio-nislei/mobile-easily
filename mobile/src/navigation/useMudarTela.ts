/**
 * Shim do `mudarTela` do web para o React Navigation.
 *
 * No protótipo web, o App.tsx trocava a tela via state (setCurrentScreen) e,
 * ao ir para 'relatorio-detalhado' com um código de pedido, aplicava o filtro
 * de pesagem antes. Aqui a troca de tela vira navigation.navigate e o filtro
 * continua vindo do AppContext — as telas continuam recebendo a MESMA prop
 * `mudarTela(tela, codigoPedido?)`, portam sem edição.
 */

import { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useApp } from '../context/AppContext';
import type { Screen } from '../types';
import type { ParamList } from './rotas';

export function useMudarTela(): (tela: Screen, codigoPedido?: string) => void {
  const navigation = useNavigation<NativeStackNavigationProp<ParamList>>();
  const { aplicarFiltro } = useApp();

  return useCallback(
    (tela: Screen, codigoPedido?: string) => {
      if (tela === 'relatorio-detalhado' && codigoPedido) {
        aplicarFiltro(codigoPedido);
      }
      navigation.navigate(tela);
    },
    [aplicarFiltro, navigation],
  );
}
