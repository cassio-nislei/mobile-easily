# Fase 4 — Validação: Lançamento de Desossa e Miúdos

**Data:** 2026-10-31  
**Status:** Concluída

## Comandos executados

| Comando | Resultado |
|---------|-----------|
| `npm run typecheck` | ✅ Passou (exit code 0) |
| `npm run validar:db` | ✅ 30/30 verificações passaram |
| `npm run validar:gate` | ❌ Falha preexistente de ambiente Node v24 (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` em `node_modules/expo`), não relacionada a estas alterações |

## Verificações funcionais

- Nova tela acessível via `mudarTela('lancamento-desossa-miudos')`
- Toggle DESSOA (verde) / MIÚDOS (laranja) grava em `desossa` / `miudos` respectivamente
- Modo manual: código produto + busca dropdown + quantidade + peso (decimal-pad pt-BR)
- Modo scanner GTIN-13: câmera → `buscarProdutoPorCodigoBarra` → localiza produto → usuário digita peso/qtde
- Lista de lançamentos exibida abaixo do formulário, sem seção de resumo
- Exclusão com confirmação remove do banco e do outbox (entidade conforme toggle)
- Outbox entidade `'desossa'` / `'miudos'` conforme toggle — sincronismo próprio, não `/api/embarque`
- Migration v15 cria tabelas `desossa` e `miudos` com `dt_sinc_rec` e índices apropriados
- `syncApi.ts` aceita `'desossa' | 'miudos'` no enum `entity` de `MobileSyncOperationSchema`
- `syncOutbox.ts` aceita `'desossa' | 'miudos'` em `EntidadeOutbox`
- `desossaMiudos.ts` com `CONCILIADO` na interface `DesossaMiudos` (ajustado após typecheck)

## Notas

- Tabelas `desossa` e `miudos` são ENTRADA no Firebird — nenhuma relação com `EMBARQUE`/`EMBARQUECX` (saída)
- Cada tabela tem seu próprio endpoint de sincronismo (`/api/data/desossa` e `/api/data/miudos`)
- `validar:gate` falha por limitação do Node v24 com ESM type stripping em `node_modules/expo` — problema de ambiente pré-existente, não regressão do código
- `validar:db` reporta `user_version = 15` após aplicação da migration v15 (ajustado no script de validação para refletir a nova versão)
