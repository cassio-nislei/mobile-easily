/**
 * Módulo para imports de ATIVOS (assets) durante a validação de runtime.
 *
 * No Metro, .svg passa pelo react-native-svg-transformer e vira um
 * componente (o app faz `import IconeAuto from '../../assets/x.svg'` e usa
 * como React.FC). Imagens (jpg/png) viram require de recursos. Aqui, o
 * import default devolve um componente inerte — presente no grafo, sem
 * render.
 */

'use strict';

module.exports = function AtivoInerte() {
  return null;
};
