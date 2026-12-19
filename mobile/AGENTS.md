This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Este projeto: porta RN do protótipo web (../frontend)

- **Navegação: React Navigation native-stack, NÃO Expo Router.** As 9 telas
  ficam em `src/components/*Screen.tsx`, registradas em
  `src/navigation/Navegacao.tsx`; as rotas tipadas vivem em
  `src/navigation/rotas.ts`. O gate de inicialização do banco é o `App.tsx`:
  `TelaBanco` até `statusBanco === 'pronto'`, depois `Navegacao`.
- `types.ts`, `src/db`, `src/api`, `src/hooks` e `src/utils` são portados do
  protótipo web (`../frontend/src`). O `scripts/portar-web.cjs` (one-shot)
  copiou os verbatim e converteu os 12 `.sql`; o `scripts/conferir-paridade.cjs`
  revalida esse contrato byte a byte a qualquer momento.
- **Não re-execute portar-web.cjs às cegas**: 4 arquivos que eram verbatim
  foram adaptados na porta (`api/syncApi.ts`, `api/dataApi.ts`, `api/index.ts`,
  `hooks/useSync.ts` — namespace `syncApi`, type aliases e `export * as` exigidos
  pelo TS 6) e seriam sobrescritos com as versões web.

## Validação (rodar antes de declarar qualquer tarefa pronta)

```bash
npm run validar              # tudo: 2 type-checks + paridade + db + gate
npm run typecheck            # tsc do app (o do Metro/IDE)
npm run typecheck:validacao  # tsc dos scripts Node (tsconfig.validacao.json)
npm run conferir:paridade    # web ↔ mobile byte a byte (verbatim, .sql, SVGs)
npm run validar:db           # runtime real: migrations, seeds, 8 repositórios
npm run validar:gate         # runtime real: App, gate, navegação e telas
npx expo export --platform android   # bundle Metro completo (grau máximo)
```

`validar:db` e `validar:gate` executam o código REAL do app dentro do Node
(react-test-renderer + `act`), com apenas a fronteira nativa substituída por
stubs fiéis (`scripts/hooks-app.mjs` → `scripts/stubs/`) — o SQLite é o real
do `node:sqlite`, o resto é o código que roda no dispositivo. Verde nessas
validações significa a mesma semântica testada no aparelho; o `expo export`
prova que o grafo inteiro compila pelo Metro. Não há ESLint configurado — o
`tsc --noEmit` strict é o verificador estático do projeto.
