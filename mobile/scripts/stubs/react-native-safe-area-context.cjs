/**
 * Stub de 'react-native-safe-area-context' para a validação de runtime.
 *
 * SafeAreaProvider/SafeAreaView viram hosts inertes (o app usa apenas esses
 * dois named imports). Insets zerados — o layout real não é o objeto da
 * validação, só a lógica do gate.
 */

'use strict';

const React = require('react');

function host(tag) {
  return function ComponenteHost(props) {
    const { children, ...resto } = props ?? {};
    return React.createElement(tag, resto, children);
  };
}

const SafeAreaProvider = host('safe-area-provider');
const SafeAreaView = host('safe-area-view');

function useSafeAreaInsets() {
  return { top: 0, bottom: 0, left: 0, right: 0 };
}

module.exports = { SafeAreaProvider, SafeAreaView, useSafeAreaInsets };
