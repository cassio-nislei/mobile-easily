/**
 * Stub de 'react-native-svg' para a validação de runtime.
 * O app só importa `type SvgProps` (type-only, eliminado no stripping), mas
 * o redirect mantém o grafo protegido caso um componente passe a importar
 * algo em runtime.
 */

'use strict';

const React = require('react');

function host(tag) {
  return function ComponenteHost(props) {
    const { children, ...resto } = props ?? {};
    return React.createElement(tag, resto, children);
  };
}

module.exports = {
  Svg: host('svg'),
  Circle: host('svg-circle'),
  Rect: host('svg-rect'),
  Path: host('svg-path'),
  G: host('svg-g'),
  Text: host('svg-text'),
  default: host('svg'),
};
