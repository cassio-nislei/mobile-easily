/**
 * Stub de '@react-native-picker/picker' para a validação de runtime.
 * O app usa `import { Picker } from ...` + `<Picker.Item ... />`.
 */

'use strict';

const React = require('react');

function host(tag) {
  return function ComponenteHost(props) {
    const { children, ...resto } = props ?? {};
    return React.createElement(tag, resto, children);
  };
}

const Picker = host('picker');
Picker.Item = host('picker-item');

module.exports = { Picker };
