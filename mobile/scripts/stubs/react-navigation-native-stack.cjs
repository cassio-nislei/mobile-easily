/**
 * Stub de '@react-navigation/native-stack' para a validação de runtime do
 * gate (scripts/validar-gate-runtime.mts).
 *
 * O Navegacao.tsx real declara 9 <Stack.Screen> dentro de <Stack.Navigator>.
 * O stub substitui só o MOTOR de navegação:
 * - Navigator lê os filhos JSX e registra cada rota (nome, componente,
 *   options) + os screenOptions em __estadoStack — o script valida o wiring
 *   real da navegação;
 * - em vez de renderizar a pilha inteira, monta a rota INICIAL (a 1ª do
 *   stack) de verdade: a TelaHome executa código real (Layout + HomeScreen
 *   + leitura do banco) e o clique no pedido pode ser observado.
 */

'use strict';

const React = require('react');

const estadoStack = {
  rotas: [],
  screenOptions: null,
};

function limparRegistros() {
  estadoStack.rotas = [];
  estadoStack.screenOptions = null;
}

function Screen() {
  // Config declarativa — o Navigator lê o elemento JSX; nunca renderiza.
  return null;
}

function Navigator({ children, screenOptions }) {
  const rotas = [];
  React.Children.forEach(children, (elemento) => {
    if (React.isValidElement(elemento)) {
      rotas.push({
        nome: elemento.props.name,
        componente: elemento.props.component,
        options: elemento.props.options ?? null,
      });
    }
  });
  estadoStack.rotas = rotas;
  estadoStack.screenOptions = screenOptions ?? null;

  const inicial = rotas[0];
  return React.createElement(
    'navegador',
    { 'data-rota-inicial': inicial?.nome ?? '' },
    inicial ? React.createElement(inicial.componente) : null,
  );
}

function createNativeStackNavigator() {
  return { Navigator, Screen };
}

module.exports = { createNativeStackNavigator, __estadoStack: estadoStack, __limparRegistros: limparRegistros };
