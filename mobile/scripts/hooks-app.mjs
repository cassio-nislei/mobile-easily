/**
 * Hooks de módulo do Node para as validações de runtime (scripts/validar-*.mts).
 *
 * 1. Redirecionam a fronteira nativa para stubs fiéis em ./stubs —
 *    expo-sqlite (sobre node:sqlite), react-native, react-navigation,
 *    AsyncStorage, NetInfo, Picker, vector-icons... Todo o resto do código
 *    do app roda real: database, migrations, repositórios, contexto, gate,
 *    navegação e telas.
 * 2. Ativos do Metro viram módulos inertes: .svg (react-native-svg-transformer
 *    → componente), imagens, e o global.css do NativeWind.
 * 3. Resolvem imports relativos SEM extensão (ex.: '../database', './migrations')
 *    vindos de arquivos .ts/.tsx/.mts: o Metro aceita isso no app, mas o
 *    resolvedor ESM padrão do Node não — o hook tenta <caminho>.ts, <caminho>.tsx
 *    e <caminho>/index.ts, na mesma ordem de precedência do Metro.
 *
 * Uso: node --experimental-transform-types --import ./scripts/hooks-app.mjs <script.mts>
 */

import { registerHooks, createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const babel = require('@babel/core');
const pluginTypescript = require('@babel/plugin-transform-typescript');
const pluginJsx = require('@babel/plugin-transform-react-jsx');

const aqui = dirname(fileURLToPath(import.meta.url));
const stub = (nome) => pathToFileURL(join(aqui, 'stubs', nome)).href;

// Especificador do pacote → URL do stub (fronteira nativa substituída).
const REDIRECIONAMENTOS = new Map([
  ['expo-sqlite', stub('expo-sqlite.cjs')],
  ['expo-camera', stub('expo-camera.cjs')],
  ['expo-audio', stub('expo-audio.cjs')],
  ['expo-crypto', stub('expo-crypto.cjs')],
  ['react-native', stub('react-native.cjs')],
  ['react-native-safe-area-context', stub('react-native-safe-area-context.cjs')],
  ['expo-status-bar', stub('expo-status-bar.cjs')],
  ['@expo/vector-icons/FontAwesome5', stub('vector-icons.cjs')],
  ['@react-navigation/native', stub('react-navigation-native.cjs')],
  ['@react-navigation/native-stack', stub('react-navigation-native-stack.cjs')],
  ['@react-native-async-storage/async-storage', stub('async-storage.cjs')],
  ['@react-native-community/netinfo', stub('netinfo.cjs')],
  ['@react-native-picker/picker', stub('picker.cjs')],
  ['react-native-svg', stub('react-native-svg.cjs')],
]);

registerHooks({
  resolve(specifier, context, nextResolve) {
    const alvo = REDIRECIONAMENTOS.get(specifier);
    if (alvo) return { url: alvo, shortCircuit: true };

    // Ativos só-existentes-no-Metro: CSS (side-effect import) vira módulo
    // vazio; svg/imagens viram componente inerte (import default).
    if (/\.css$/.test(specifier)) {
      return { url: stub('vazio.cjs'), shortCircuit: true };
    }
    if (/\.(svg|jpe?g|png)$/.test(specifier)) {
      return { url: stub('ativo.cjs'), shortCircuit: true };
    }

    const paiEhTs = context.parentURL !== null && /\.(ts|tsx|mts|mjs)$/.test(context.parentURL);
    if (specifier.startsWith('.') && paiEhTs && !/\.(ts|tsx|mts|js|mjs|cjs|json|css|svg)$/.test(specifier)) {
      for (const sufixo of ['.ts', '.tsx', '/index.ts']) {
        const candidata = `${specifier}${sufixo}`;
        const url = new URL(candidata, context.parentURL).href;
        try {
          if (existsSync(fileURLToPath(url))) {
            return { url, shortCircuit: true };
          }
        } catch {
          // URL inválida — cai para o resolvedor padrão
        }
      }
    }

    return nextResolve(specifier, context);
  },

  load(url, context, nextLoad) {
    // .tsx: JSX não é sintaxe eliminável — o Node não carrega .tsx de jeito
    // nenhum (type-stripping só cobre .ts sem JSX). O Metro transforma JSX
    // com babel; aqui a mesma transformação, com os plugins já presentes
    // nas deps do Expo.
    if (url.endsWith('.tsx')) {
      const arquivo = fileURLToPath(url);
      const { code } = babel.transformSync(readFileSync(arquivo, 'utf8'), {
        filename: arquivo,
        sourceType: 'module',
        babelrc: false,
        configFile: false,
        plugins: [
          [pluginTypescript, { isTSX: true, allExtensions: true }],
          [pluginJsx, { runtime: 'automatic' }],
        ],
      });
      return { format: 'module', shortCircuit: true, source: code };
    }
    return nextLoad(url, context);
  },
});
