const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// react-native-svg-transformer: importa arquivos .svg como componentes React
// (substitui os imports `?raw` do Vite usados no protótipo web)
config.transformer.babelTransformerPath = require.resolve('react-native-svg-transformer');
config.resolver.assetExts = config.resolver.assetExts.filter((ext) => ext !== 'svg');
config.resolver.sourceExts.push('svg');

// NativeWind: compila as classes Tailwind do global.css
module.exports = withNativeWind(config, { input: './global.css' });
