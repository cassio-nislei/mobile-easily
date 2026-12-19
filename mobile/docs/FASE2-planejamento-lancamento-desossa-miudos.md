# Fase 2 — Planejamento: Lançamento de Desossa e Miúdos

**Data:** 2026-10-31  
**Status:** Concluída

## Escopo

Criar uma única tela `LancamentoDesossaMiudosScreen.tsx` que atenda tanto desossa (tabela `desossa`) quanto miúdos (tabela `miudos`), com dois modos de entrada (manual e scanner GTIN-13), lista de lançamentos sem resumo, toggle com lados coloridos, e registro de rota/menu. As tabelas têm endpoints de sincronismo próprios (`/api/data/desossa` e `/api/data/miudos`), não `/api/embarque`.

## Arquivos a criar

| Arquivo | Descrição |
|---------|-----------|
| `src/db/sql/desossa.ts` | DDL da tabela `desossa` (migration v15) |
| `src/db/sql/miudos.ts` | DDL da tabela `miudos` (migration v15) |
| `src/db/repositorios/desossaMiudos.ts` | Repository factory + operações `desossa` e `miudos` (salvar, excluir, listar por nome, excluir por gtin, etc.) |
| `src/components/LancamentoDesossaMiudosScreen.tsx` | Nova tela principal |
| `docs/FASE1-analise-lancamento-desossa-miudos.md` | Análise (esta fase 1) |
| `docs/FASE2-planejamento-lancamento-desossa-miudos.md` | Planejamento (esta fase 2) |
| `docs/FASE3-implementacao-lancamento-desossa-miudos.md` | Implementação (esta fase 3) |
| `docs/FASE4-validacao-lancamento-desossa-miudos.md` | Validação (esta fase 4) |

## Arquivos a modificar (com backup em `bck/`)

| Arquivo | Alteração | Backup |
|---------|-----------|--------|
| `src/db/migrations.ts` | Adicionar imports `ddlDesossa`, `ddlMiudos` e migration v15 | `bck/migrations.ts.bak` |
| `src/db/repositorios/syncOutbox.ts` | Estender `EntidadeOutbox` para incluir `'desossa' \| 'miudos'` | `bck/syncOutbox.ts.bak` |
| `src/api/syncApi.ts` | Estender `MobileSyncOperationSchema.entity` enum para incluir `'desossa' \| 'miudos'` | `bck/syncApi.ts.bak` |
| `src/components/LancamentoDesossaMiudosScreen.tsx` | Reescrita da tela para usar `desossaMiudos.ts` (substitui embarque/embarquescx) | `bck/LancamentoDesossaMiudosScreen.tsx.bak` |

## Arquivos não modificados (apenas leitura/referência)

- `src/types.ts` — já tem `'lancamento-desossa-miudos'` no `Screen` union; nenhuma mudança necessária
- `src/navigation/Navegacao.tsx` — já tem rota registrada e `TelaLancamentoDesossaMiudos`; nenhuma mudança necessária
- `src/components/HomeScreen.tsx` — já tem item de menu "Desossa/Miudos"; nenhuma mudança necessária
- `src/utils/etiquetaBalanca.ts` — parser de etiqueta GTIN (reutilizado)
- `src/utils/datasProducao.ts` — helpers de data (reutilizados)
- `src/components/PesagemCameraScanner.tsx` — scanner de câmera (reutilizado)
- `src/db/repositorios/produtos.ts` — `buscarProdutoPorCodigoBarra`, `buscarProdutoPorCodigo`, `buscarProdutos`
- `src/db/repositorios/pedidos.ts` — `buscarNomeProdutoDoPedido`

## Ordem de implementação

1. Criar `src/db/sql/desossa.ts` e `src/db/sql/miudos.ts`
2. Editar `src/db/migrations.ts` — adicionar migration v15
3. Criar `src/db/repositorios/desossaMiudos.ts`
4. Editar `src/db/repositorios/syncOutbox.ts` — estender `EntidadeOutbox`
5. Editar `src/api/syncApi.ts` — estender enum `entity`
6. Reescrever `src/components/LancamentoDesossaMiudosScreen.tsx` — usar `desossaMiudos.ts`
7. Escrever documentação markdown (FASE1-FASE4)
8. Executar `npm run typecheck` e `npm run validar:db`

## Requisitos funcionais mapeados para código

| Requisito | Implementação |
|-----------|---------------|
| Toggle DESSOA/MIÚDOS com lados coloridos | `Pressable` lado verde/laranja, estado `modoTabela` |
| Tabela `desossa` para desossa, `miudos` para miúdos | `salvarLancamentoDesossa` / `salvarLancamentoMiudos` conforme toggle |
| Endpoints de sincronismo próprios (não `/api/embarque`) | Outbox entidades `'desossa'` / `'miudos'` em `syncOutbox.ts` e `syncApi.ts` |
| Modo manual (código, quantidade, peso) | Formulário igual `PesagemManualScreen` |
| Modo scanner GTIN-13 → localizar produto por CODBARRA | `PesagemCameraScanner` + `buscarProdutoPorCodigoBarra` |
| Após leitura GTIN, digitar peso e quantidade | Estado `produtoGtin` preenche produto, usuário preenche peso/qtde |
| Lista de lançamentos abaixo, sem resumo | `ScrollView` com registros, nenhum bloco de resumo |
| Exclusão com confirmação | `excluirDesossaPorGtin` / `excluirMiudosPorGtin` + `Alert.alert` |

## Critérios de aceite

- `npm run typecheck` passa sem erros
- `npm run validar:db` passa 30/30 verificações
- Tela acessível via `mudarTela('lancamento-desossa-miudos')`
- Toggle alternando grava `desossa` vs `miudos`
- Scanner GTIN-13 localiza produto por CODBARRA
- Lista exibe lançamentos sem seção de resumo
- `desossa` e `miudos` usam outbox entities distintas
