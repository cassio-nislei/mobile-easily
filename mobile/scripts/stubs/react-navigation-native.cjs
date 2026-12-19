/**
 * Stub de '@react-navigation/native' para a validação de runtime do gate.
 *
 * - NavigationContainer vira um host inerte 'navigation-container' — é o
 *   marcador observável de que o gate liberou a navegação.
 * - useNavigation devolve um gravador: cada navigate() registra o nome da
 *   rota em __estadoNavegacao (o script usa isso para validar o clique no
 *   pedido → navigate('pesagem')).
 * - useFocusEffect/useIsFocused cobrem padrões de tela (não montadas no
 *   teste do gate, mas o import precisa existir no grafo).
 */

'use strict';

const React = require('react');

const estadoNavegacao = {
  /** Última rota passada para navigate() */
  navegadoPara: null,
};

function NavigationContainer(props) {
  const { children } = props ?? {};
  return React.createElement('navigation-container', null, children);
}

function useNavigation() {
  return {
    navigate(nome) {
      estadoNavegacao.navegadoPara = nome;
    },
    goBack() {},
    setOptions() {},
  };
}

function useFocusEffect(efeito) {
  // Contrato fiel ao @react-navigation/native: o callback roda DENTRO de um
  // efeito (na montagem e quando a identidade do callback muda) e o cleanup
  // roda ao desmontar. Chamar o callback direto no render faria o efeito
  // reexecutar a cada render (loop infinito de setState).
  React.useEffect(() => {
    if (typeof efeito === 'function') return efeito();
    return undefined;
  }, [efeito]);
}

function useIsFocused() {
  return true;
}

module.exports = {
  NavigationContainer,
  useNavigation,
  useFocusEffect,
  useIsFocused,
  __estadoNavegacao: estadoNavegacao,
};
