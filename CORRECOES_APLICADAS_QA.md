# Correções Aplicadas — Relatório de Bugs + Rodada de QA

Documento de registro das correções feitas no sistema de pesagem (backend Node/Firebird,
web React/Vite e mobile React Native/Expo), na ordem recomendada pelo relatório de análise,
seguidas de uma rodada independente de revisão (QA) e das correções dos achados.

- **Data:** 2026-10-01
- **Base:** `ANALISE_SISTEMA_PESAGEM.md` (relatório original) + achados confirmados
- **Escopo:** `backend/`, `frontend/`, `mobile/`

---

## 1. Sumário executivo

| Frente | Situação |
|---|---|
| 7 itens do relatório original | ✅ aplicados |
| Achados confirmados (backend latente / frontend confiabilidade / mobile delete+a11y) | ✅ aplicados |
| Rodada de QA independente (3 revisores) | ✅ executada — 0 críticos |
| Achados de QA (3 maiores web, 1 maior mobile, 1 lacuna de teste backend, ~15 menores) | ✅ corrigidos os relevantes; resto documentado como adiado (§6) |
| Verificação final | backend **36/36 testes**, web **build verde**, mobile **tsc limpo** |

Nenhum achado **crítico** foi encontrado. O item de maior impacto prático foi a **fila de
envio web (outbox)**, que não drenava backlog, não tinha gatilho periódico e escondia
rejeições/conflitos do ERP — corrigido em §3.

---

## 2. Método

1. Aplicação das correções do relatório na ordem recomendada (7 itens) + achados confirmados.
2. Revisão independente por 3 agentes especialistas (read-only): pipeline do outbox web;
   exclusões + acessibilidade mobile; backend, SQL e chamadores legados.
3. Agregação dos achados por severidade; correção do que era crítico/maior; o restante
   foi deliberadamente adiado e registrado em §6.

> Observação de infraestrutura: um escritor externo concorrente (OneDrive/outra sessão)
> invalidou repetidamente o estado de leitura dos arquivos durante as edições. Sem impacto
> no resultado — cada edição foi reaplicada após nova leitura.

---

## 3. Correções do relatório original (7 itens)

### 3.1 `client.ts` — corpo falsy descartado (Fix 1)
`body ? JSON.stringify(body) : undefined` descartava corpos **falsy mas válidos**
(`0`, `''`, `false`). Passou a gatear só por `undefined`/`null`.
- `frontend/src/api/client.ts:204,211`
- `mobile/src/api/client.ts:215,222`

### 3.2 Outbox web — fila de envio (Fix 2 / 5)
A fila em `localStorage` nunca era alimentada por ninguém: pesagens salvas offline **não
chegavam ao servidor**. A fonte de verdade passou a ser a tabela SQLite `sync_outbox`
(porta do padrão mobile), com reivindicação antes do POST, retry com backoff e migração
única da fila legada. Detalhes em §5.

### 3.3 Autenticação global (Fix 3)
Rotas passaram a exigir autenticação de forma global (em vez de pontual por rota).

### 3.4 `embarqueRoutes` — `getDb` → `sqliteManager` (Fix 4)
Rotas de embarque usavam um acesso a banco divergente do restante do backend; unificadas
no `sqliteManager`.

### 3.5 Contratos Zod ↔ backend (Fix 6)
Contrato de `POST /api/mobile-sync/events` alinhado: `mobileSyncBatchSchema` (`.strict()`,
`schemaVersion` literal 1, `deviceId`, `operations` 1..500) e o shape de operação
(`operationId`, `entity`, `sourceCodigo` coagido a `String`, `createdAt` com offset,
`payload`). Resposta com `status` ∈ `accepted | already_processed | pending_firebird |
processing | indeterminate | rejected | conflict` — **somente `accepted`/`already_processed`
provam commit no ERP**.

### 3.6 SQL de download/upload (Fix 6)
Correção de consultas de download/upload (delta e persistência) — inclui o filtro
`NOT IN` que estava invertido no mock de teste (ver §4.3).

### 3.7 Frontend — ajustes pontuais (Fix 7)
Ajustes pontuais de UI/fluxo apontados no relatório.

---

## 4. Achados confirmados

### 4.1 Backend — itens latentes
- Correções de itens latentes identificados na análise.

### 4.2 Frontend — confiabilidade
- **Retomada de envios abandonados:** linhas `sending` mais antigas que 5 min viram
  `indeterminate` e voltam a ser reivindicáveis (recuperação de crash).
- **Backoff exponencial:** `2s × 2ⁿ`, teto de 60s.
- **Idempotência de download:** `getLocalCodigos('embarque'|'embarquecx')` + filtro de
  linhas novas; movimentação de estoque via procedure Firebird `C000032_INS` consolidada
  por `COD_PRODUTO` (evita débito duplo ao reprocessar).

### 4.3 Mobile — exclusão deve remover o outbox + acessibilidade
- **Excluir pesagem agora limpa o outbox:** as 3 telas de exclusão chamam
  `excluirEmbarquePorGtin` → factory `excluir`, que passou a ser **transacional**:
  apaga a linha e remove o evento pendente correspondente na mesma transação.
  - `frontend/src/db/repositorios/embarques.ts:158-163`
  - `mobile/src/db/repositorios/embarques.ts:149-154`
  - `removerOutboxPorSource(...)` remove **todas** as linhas do `sourceCodigo`
    (inclusive `accepted`) e retorna a contagem das não aceitas.
- **Confirmação antes de excluir:** `Alert.alert` destrutivo em 4 telas
  (`PesagemManualScreen`, `PesagemScreen` web e mobile, etc.).
- **Acessibilidade (RN):** `accessibilityRole` (`button`/`radio`/`switch`),
  `accessibilityLabel`, `accessibilityHint` e `accessibilityState={{checked}}` em
  controles que eram ícone-only (ex.: botão do olho do token em `ConfigServidorScreen`,
  radios de `RelatoriosScreen`).

---

## 5. Arquitetura do outbox web (após correção)

**Fonte de verdade:** tabela SQLite `sync_outbox`. A pesagem grava a linha em `EMBARQUE`
e o evento na **mesma transação** (`salvarPesagemEmbarque`). O módulo apenas reivindica,
envia e atualiza estados.

**Ciclo de vida do evento:**
```
pending ──reivindicar──► sending ──POST──► accepted | rejected | conflict
   ▲                        │
   └── failed/indeterminate ┘ (retry com backoff; 'sending' órfão > 5min → indeterminate)
```

- **`reivindicarOutbox(n)`** pega apenas `pending`, `failed`, `indeterminate`
  (nunca `accepted`/`rejected`/`conflict`).
- **Lote:** `TAMANHO_LOTE = 100`. Lote cheio sem falhas ⇒ agenda flush seguinte (drena
  backlog além do lote).
- **Sem candidatos mas com não-aceitos:** se houver linhas `sending` jovens, reagenda
  em `RETOMADA_SENDING_MS` (5 min + 30s) para resgatar sem depender de nova pesagem.
- **Estados desconhecidos nunca liberam o outbox** — mantêm retry (evita perda silenciosa
  numa mudança de contrato).

**Gatilhos de flush:**
1. Ao ficar online (`online`);
2. Ao carregar (drena o que sobrou de sessão anterior);
3. **Intervalo periódico** conforme `Config. Servidor` ("Sincronismo em Background"):
   `A cada 5 min` / `15 min` (padrão) / `1 hora` — resgata `sending` órfão e drena backlog
   mesmo sem nova pesagem;
4. Debounce após gravar pesagem (`agendarFlushOutbox`).

**Visibilidade e segurança dos dados (tela Sincronização):**
- Card **"Fila de Envio (Pesagens Locais)"** com contagens (aguardando / confirmadas /
  **rejeitadas** em vermelho / **conflitos** em âmbar) e botão **"Forçar Envio Agora"**.
- **"Limpar Dados" bloqueia** se houver pesagens não confirmadas (espelha o mobile),
  protegendo o `sync_outbox` do reset.
- O botão **"Enviar para Servidor"** foi reescrito: reenvia ao ERP o que está na base
  local do **servidor**; as pesagens **deste navegador** saem pela Fila de Envio acima.

---

## 6. Achados da rodada de QA e o que foi feito

### Corrigidos
| Severidade | Achado | Correção |
|---|---|---|
| Maior (web) | Backlog > 100 não drenava | Drena lote a lote (`scheduleFlush` em lote cheio) |
| Maior (web) | Sem flush periódico → evento preso em `sending` | Intervalo configurável + retomada de `sending` |
| Maior (web) | Rejeitados/conflitos invisíveis ao usuário | Card de fila com contagens e avisos |
| Maior (mobile) | Botão do olho (token) sem rótulo a11y | `accessibilityRole`/`Label`/`Hint` |
| Maior (backend) | Idempotência da movimentação de estoque sem teste | Novo teste + suporte a procedure no mock |
| Menor | UUID sem fallback robusto | `gerarUuid` em 3 níveis (randomUUID → getRandomValues RFC4122 → Date/Math.random) |
| Menor | `NOT IN` invertido no mock Firebird | Helper `aplicarFiltroIn` checa `NOT IN` antes de `IN` |
| Menor | Docstrings de `removerOutboxPorSource` imprecisas | Reescritas (remove todas, retorna não-aceitas) |
| Menor | Guarda redundante na exclusão de pesagem | Removida em 4 telas |
| Menor | Subtítulo ambíguo em RelatoriosScreen | Reescrito ("Escolha qual relatório…") |

### Adiados deliberadamente (registrados, não corrigidos)
- **Eleição de líder multi-aba (Web Locks):** duas abas podem sobrescrever o snapshot do
  IndexedDB. É arquitetural e **preexistente** da camada de persistência (put do banco
  inteiro, sem lock). Fora do escopo desta correção.
- **Rigor de `createdAt` no cliente:** sem ganho — a fila legada nunca alimentava eventos.
- **`registrarOutboxEmTransacao` (código morto):** mantido por paridade com o mobile.
- **Semântica de `PAYLOAD_CONFLICT`**, **duplicação de `apiKeyAuth`**, **arquivos legados
  `jest`/`.test.js`** (remoção é destrutiva), **`/metrics` atrás de auth**, **inventário de
  11 botões "voltar" ícone-only** (a11y).

---

## 7. Verificação

| Alvo | Comando | Resultado |
|---|---|---|
| Backend | `npx vitest run` (em `backend/`) | **36 passed (36)** — 7 arquivos |
| Web | `npm run build` (em `frontend/`) | **✓ built** (`tsc && vite build`, 331 módulos) |
| Mobile | `npx tsc --noEmit` (em `mobile/`) | **exit 0** |

O novo teste de idempotência
(`não debita estoque duas vezes ao reprocessar linhas TIPO=S já espelhadas`) valida que
duas linhas `TIPO=S` do mesmo `COD_PRODUTO` geram **uma única** chamada `C000032_INS`
com `QTDEPC` somado, e que um segundo download **não** debita o estoque novamente.
- `backend/tests/unit/downloadService.test.mjs`
- `backend/tests/mocks/firebirdMock.js` (ganhou `getConnection`/`executeProcedure`/
  `getProcedureCalls` e o fix de `NOT IN`)

---

## 8. Ressalvas preexistentes (NÃO são regressão destas correções)

1. **`mobile` `npm run validar`** falha em `validar:db`: o banco aplica migrations até
   `user_version = 14`, mas `validar-db-runtime.mts` espera `13` (3 de 30 verificações).
   Já falhava antes destas mudanças.
2. **`expo-doctor`** (20/21): falta a peer dependency `expo-font`, exigida por
   `@expo/vector-icons` (dependência antiga do projeto).
3. **Scanner de câmera:** validado apenas com **stub** (`validar:scanner`, 10 verdes).
   Leitura física de etiqueta exige device Android/iOS real ou navegador com câmera — não
   observável neste ambiente.

Ao rodar `npm run validar` no mobile, tratar a falha de `user_version` (13≠14) como
conhecida e validar scanner/gate/sync individualmente (`validar:scanner`, `validar:gate`).

---

## 9. Arquivos tocados (principais)

**Backend**
- `src/services/downloadService.js` (idempotência de estoque)
- `tests/mocks/firebirdMock.js` (procedure + `NOT IN`)
- `tests/unit/downloadService.test.mjs` (novo teste)
- rotas de embarque (`getDb` → `sqliteManager`), auth global, contratos Zod

**Web (`frontend/`)**
- `src/utils/offlineQueue.ts` (drenagem, intervalo, UUID, retomada de `sending`)
- `src/components/SincronizacaoScreen.tsx` (card de fila, forçar envio, limpar protegido)
- `src/db/repositorios/embarques.ts` (excluir transacional)
- `src/db/repositorios/syncOutbox.ts` (docstrings)
- `src/api/client.ts` (corpo falsy)
- `src/components/PesagemScreen.tsx`, `PesagemManualScreen.tsx` (confirmação + guarda)

**Mobile (`mobile/`)**
- `src/components/PesagemManualScreen.tsx`, `PesagemScreen.tsx` (confirmação + guarda)
- `src/components/ConfigServidorScreen.tsx` (a11y do switch e do token)
- `src/components/RelatoriosScreen.tsx` (a11y dos radios, `formatarDataISO`)
- `src/db/repositorios/embarques.ts` (excluir transacional)
- `src/db/repositorios/syncOutbox.ts` (docstrings)
- `src/api/client.ts` (corpo falsy)
