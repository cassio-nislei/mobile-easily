/**
 * Stub de 'react-native' para a validação de runtime do gate de navegação
 * (scripts/validar-gate-runtime.mts).
 *
 * Cada primitiva vira um host inerte com tag minúscula (view, text, ...): o
 * react-test-renderer monta os "nativos" sem ambiente real, e o toJSON()
 * devolve uma árvore caminhável — os textos, props e onPress ficam
 * inspecionáveis pelo script. Nada de estilo é interpretado (className do
 * NativeWind é só uma prop ignorada), o que é o correto para validar lógica.
 *
 * Cobertura: exatamente os named imports usados pelo app (grep em src/):
 * ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, TextInput,
 * View.
 */

'use strict';

const React = require('react');

/** Cria um componente host inerte que renderiza a tag minúscula dada. */
function host(tag) {
  return function ComponenteHost(props) {
    const { children, ...resto } = props ?? {};
    return React.createElement(tag, resto, children);
  };
}

const View = host('view');
const Text = host('text');
const Pressable = host('pressable');
const ScrollView = host('scroll-view');
const TextInput = host('text-input');
const Switch = host('switch');
const ActivityIndicator = host('activity-indicator');

const Alert = { alert: () => {} };

module.exports = { View, Text, Pressable, ScrollView, TextInput, Switch, ActivityIndicator, Alert };
