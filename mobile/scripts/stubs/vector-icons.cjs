/**
 * Stub de '@expo/vector-icons/FontAwesome5' para a validação de runtime.
 *
 * O app importa o default (Icon) e o envolve no componente Icone. Aqui ele
 * vira um host inerte que carrega o name como prop — o glyp real é
 * irrelevante para a lógica do gate.
 */

'use strict';

const React = require('react');

function Icon(props) {
  const { children, ...resto } = props ?? {};
  return React.createElement('icone', resto, children);
}

module.exports = Icon;
