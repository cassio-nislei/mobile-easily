# Fase 1 — Análise: Lançamento de Desossa e Miúdos

**Data:** 2026-10-31  
**Status:** Concluída  
**Arquivos afetados:** nenhum (análise apenas)

## Requisitos

O usuário precisa de uma nova tela mobile para lançamentos de **desossa** e **miúdos** com as seguintes características:

1. **Uma única tela para ambos** — desossa e miúdos são a mesma tela, diferindo apenas na tabela gravada:
   - Desossa → tabela `desossa`
   - Miúdos → tabela `miudos`

2. **Desossa/miudos são ENTRADA no Firebird** — não há nenhuma relação com embarque, que é SAÍDA. Cada uma tem seus **próprios endpoints de sincronismo** (`/api/data/desossa` e `/api/data/miudos`), não `/api/embarque`.

3. **Dois modos de entrada:**
   - **Manual:** igual a `PesagemManualScreen` — código do produto (com busca dropdown), quantidade e peso (decimal-pad, vírgula pt-BR).
   - **Automático:** igual a `PesagemScreen` scanner, mas lendo **GTIN-13** para localizar o produto por `CODBARRA`, depois o usuário digita peso e quantidade.

4. **Lista abaixo do formulário** — sem seção de resumo (ao contrário de `PesagemScreen` e `PesagemManualScreen` que têm resumo).

5. **Toggle button com lados coloridos** — um lado "DESSOA" (verde), outro lado "MIÚDOS" (laranja), em vez de rótulos ligado/desligado.

6. **Não alterar nada existente** — apenas adicionar arquivos novos e backups antes de modificar existentes.

7. **Tabelas SQLite compatíveis com a documentação da API** — `desossa` e `miudos` são novas tabelas criadas na migration v15, espelho das tabelas do Firebird com coluna `dt_sinc_rec`.

## Contextos técnicos já mapeados

- Stack: Expo SDK 57 / React Native 0.86.3, React 19.2.3, TypeScript 6.0.3
- Navegação: React Navigation native-stack (9 rotas em `src/navigation/Navegacao.tsx`)
- Banco: expo-sqlite síncrono (`openDatabaseSync`, `runSync`, `getAllSync`, `getFirstSync`, `execSync`)
- Migrations: `PRAGMA user_version` (atualmente v14); migration v15 cria `desossa` e `miudos`
- Repository factory: `criarRepositorioDesossaMiudos(tabela, entidade)` em `src/db/repositorios/desossaMiudos.ts`
- `salvarLancamentoDesossa` / `salvarLancamentoMiudos` gravam na tabela correta com defaults mobile (TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='N', TIPO=1, MARCA='1', etc.)
- Outbox pattern: `syncOutbox.ts` com entidades `'desossa'` e `'miudos'` suportadas (extendido de `'embarque'` | `'embarquecx'`)
- Parser de etiqueta: `src/utils/etiquetaBalanca.ts` (`interpretarEtiquetaBalanca`) — 20 ou 22 dígitos
- Busca produto por código de barras: `buscarProdutoPorCodigoBarra(codBarra)` em `src/db/repositorios/produtos.ts`
- Componentes existentes para referência: `PesagemManualScreen.tsx`, `PesagemScreen.tsx`, `PesagemCameraScanner.tsx`, `HomeScreen.tsx`

## Decisões de design

| Decisão | Justificativa |
|---------|---------------|
| Uma tela `LancamentoDesossaMiudosScreen.tsx` com toggle | Requisito do usuário: desossa e miúdos são a mesma tela, diferindo só na tabela |
| Toggle com lados coloridos (verde DESSOA / laranja MIÚDOS) | Requisito: "coloridos nos lados em vez de ligado/desligado" |
| Reusar `PesagemCameraScanner` para leitura GTIN-13 | Já existe, lida com permissões de câmera, beep e fallback manual |
| GTIN-13 localiza produto por `CODBARRA` | Requisito: "GTIN13 para localizar produto" |
| Após localizar produto, entrar no modo manual de peso/qtde | Requisito: "entrada peso e quantidade" |
| Sem seção de resumo | Requisito explícito: "lista abaixo, NO resumo/summary section" |
| Tabelas próprias `desossa` / `miudos`, endpoints próprios | Correção do usuário: desossa/miudos são entrada, embarque é saída — sem relação |
| Migration v15 cria `desossa` e `miudos` com `dt_sinc_rec` | Espelho do Firebird, pronto para sincronismo com `/api/data/desossa` e `/api/data/miudos` |
| Outbox entidades `'desossa'` | `'miudos'` em `syncOutbox.ts` e `syncApi.ts` | Cada tabela sincroniza de forma independente |
| Backup em `bck/` antes de modificar existentes | Requisito do usuário |

## Erros conhecidos (preexistentes, não regressão)

- `validar:gate` falha no Node v24 por `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` no `node_modules/expo` — problema de ambiente, não de código.
- `user_version 13≠14` no `validar:db` é conhecido, não regressão.
- `expo-font` peer dep conhecido, não regressão.

## Próximas fases

- Fase 2: Planejamento detalhado (arquivos a criar/modificar, ordem)
- Fase 3: Implementação da tela e ajuste de syncApi/syncOutbox
- Fase 4: Validação (`typecheck`, `validar:db`)
