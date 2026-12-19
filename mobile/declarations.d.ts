// CSS entra no grafo como efeito colateral do NativeWind (withNativeWind no
// metro.config.js) — o Metro consome o arquivo; pro TypeScript ele é vazio.
declare module '*.css';

// react-native-svg-transformer transforma .svg em componente React
declare module '*.svg' {
  import React from 'react';
  import { SvgProps } from 'react-native-svg';
  const content: React.FC<SvgProps>;
  export default content;
}
