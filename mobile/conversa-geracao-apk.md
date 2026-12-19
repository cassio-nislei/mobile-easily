# Conversa: geração do APK

## Usuário

Como gerar o APK desse projeto?

## Assistente

O projeto já possui um perfil `preview` configurado em `eas.json` para gerar APK:

```json
"preview": {
  "distribution": "internal",
  "android": {
    "buildType": "apk"
  }
}
```

Comandos principais:

```powershell
cd C:\Users\developer\Documents\app_Easy\app_easily\mobile
npm install
npx eas-cli@latest login
npx eas-cli@latest whoami
npm run validar
npx eas-cli@latest build --platform android --profile preview
```

O perfil `preview` gera um arquivo `.apk` para instalação direta em dispositivos Android.
O perfil `production` gera um `.aab`, normalmente usado para publicação na Google Play.

## Usuário

Ao executar `npm install`, ocorreu o erro:

```text
npm error code ERESOLVE
npm error ERESOLVE could not resolve
npm error Could not resolve dependency:
npm error peer react@"^19.3.0" from react-native@0.88.0
```

O projeto tinha `react@19.2.3`, enquanto `react-native@0.88.0` exige React `^19.3.0`.

## Assistente

A causa era uma combinação de dependências desalinhada:

- `react-native@0.88.0` exigindo React `^19.3.0`;
- projeto usando `react@19.2.3`;
- módulos Expo 57 misturados com Expo 58.

Foi executado:

```powershell
npx expo install --fix
```

As dependências foram alinhadas ao Expo SDK 58. Entre as alterações, destacam-se:

```json
"expo-audio": "~58.0.9",
"expo-battery": "~58.0.3",
"expo-camera": "~58.0.11",
"expo-crypto": "~58.0.7",
"expo-font": "~58.0.9",
"expo-sqlite": "~58.0.13",
"expo-status-bar": "~58.0.3",
"react": "19.3.0",
"react-native": "^0.88.0",
"react-native-reanimated": "4.7.1",
"react-native-safe-area-context": "~5.10.1",
"react-native-screens": "~4.30.0",
"react-native-svg": "15.16.0",
"react-native-worklets": "0.13.0",
"@types/react": "~19.3.0",
"babel-preset-expo": "~58.0.0"
```

Também foi adicionada a dependência peer necessária:

```powershell
npx expo install expo-asset
```

Depois disso, os comandos passaram:

```powershell
npm install
npm run typecheck
```

## Comando final para gerar o APK

Na pasta `mobile`, executar:

```powershell
cd C:\Users\developer\Documents\app_Easy\app_easily\mobile
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

No primeiro build, caso seja solicitada uma chave de assinatura Android, selecionar a opção para o EAS gerar e gerenciar uma nova keystore.

Ao finalizar, o EAS exibirá um link para baixar o APK.

## Observação

O diagnóstico do Expo indicou um aviso independente sobre `nativewind` e Tailwind CSS:

```text
NativeWind only supports Tailwind CSS v3
```

O projeto declara Tailwind CSS 4. A instalação e o typecheck passaram, mas essa combinação deve ser revisada se surgirem erros no Metro ou problemas visuais nos estilos.

## Usuário

Ao executar o build:

```powershell
npx eas-cli@latest build --platform android --profile preview
```

O EAS informou:

```text
The field "cli.appVersionSource" is not set, but it will be required in the future.
Error loading Metro config at:
C:\Users\developer\Documents\app_Easy\app_easily\mobile\metro.config.js
NativeWind only supports Tailwind CSS v3
```

## Assistente

O erro ocorreu porque o projeto usava Tailwind CSS 4 com NativeWind v4, cuja configuração instalada exige Tailwind CSS 3.

Foi executado:

```powershell
npm install --save-dev tailwindcss@~3.4.19
```

Depois, o bundle revelou outro erro de resolução:

```text
Unable to resolve "react-native-css-interop/jsx-runtime"
```

Para garantir que o Metro pudesse resolver o pacote diretamente, foi adicionada a dependência:

```powershell
npm install react-native-css-interop@0.2.7
```

Também foi removido do `app.json` o campo inválido:

```json
"usesCleartextTraffic": true
```

Essa configuração já é aplicada pelo plugin local `plugins/withCleartextTraffic.js`, portanto a remoção evita a duplicidade e mantém o comportamento Android.

## Validações finais

As validações foram executadas com sucesso:

```powershell
npm run typecheck
```

Resultado: TypeScript passou.

```powershell
npx expo-doctor
```

Resultado:

```text
20/20 checks passed. No issues detected!
```

```powershell
npx expo export --platform android
```

Resultado:

```text
Android Bundled successfully
Exported: dist
```

O Metro compilou o bundle Android com sucesso, processando 1515 módulos.

## Comando atualizado para gerar o APK

Com as correções aplicadas, executar:

```powershell
cd C:\Users\developer\Documents\app_Easy\app_easily\mobile
npx eas-cli@latest build --platform android --profile preview
```

O aviso sobre `cli.appVersionSource` não bloqueia o build; trata-se de uma configuração que será exigida pelo EAS em versões futuras.
