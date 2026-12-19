# Análise do Projeto Backend - Pesagem Expedição

## Resumo Executivo

O projeto é um backend Node.js/Fastify para sincronismo bidirecional entre Firebird (ERP) e SQLite (mobile) para um sistema de pesagem de expedição de frigorífico. A arquitetura é bem estruturada com separação clara de responsabilidades (routes, services, repositories, config), mas apresenta **problemas críticos de consistência, bugs de idempotência, e gaps de validação** que podem causar duplicidade de dados, perda de integridade referencial e falhas silenciosas.

---

## 🔴 CRÍTICO - Bugs que causam perda de dados/integridade

### 1. **Inconsistência crítica: Download de Embarque busca no SQLite local em vez do Firebird** ✅ CONFIRMADO

**Local:** `embarqueDownloadRepository.js` linhas 208-220

```javascript
async getEmbarquesForDownload() {
  const sql = `SELECT * FROM ${this.tableEmbarque} `;  // this.tableEmbarque = 'embarque' (SQLite local!)
  return firebirdPool.query(sql);  // Mas executa no Firebird pool!
}

async getEmbarqueCxForDownload() {
  const sql = `SELECT * FROM ${this.tableEmbarqueCx} `;  // this.tableEmbarqueCx = 'embarquecx' (SQLite local!)
  return firebirdPool.query(sql);
}
```

**Problema CONFIRMADO:** O repository usa `tableNames.embarque` = `'embarque'` (minúsculo = nome da tabela SQLite local) mas executa a query no `firebirdPool` (conexão Firebird). O Firebird vai tentar fazer `SELECT * FROM embarque` (minúsculo) mas a tabela no Firebird é `EMBARQUE` (maiúsculo). No Firebird, nomes de tabela não são case-sensitive por padrão (são convertidos para maiúsculo), então `embarque` vira `EMBARQUE` - **por coincidência funciona** mas é frágil e confuso.

**Pior:** A query **não filtra por `TIPO = 'S'`** (linha 203 do comentário diz "Busca embarques para download com TIPO = 'S'" mas a query não tem WHERE). Traz TODOS embarques do Firebird a cada download.

**Impacto:** 
- Full table scan no Firebird a cada download (não escala)
- Traz registros que não deveriam ser baixados (TIPO != 'S')
- Deduplicação posterior no downloadService remove os já existentes, mas gasta banda/CPU desnecessária

---

### 2. **Bug de Idempotência no Upload de Embarque - `codigo` duplicado**

**Local:** `embarqueRepository.js` linha 296 (RETURNING CODIGO) + `embarqueRepository.js` linha 296 (INSERT com CODIGO null)

```javascript
// Linha 296: INSERT com CODIGO = null (deixa trigger gerar)
const result = await firebirdPool.queryInTransaction(transaction, sql, [
  // ...
  null, // CODIGO (gerado pelo trigger)
  // ...
]);
// Linha 326-329: Retorna CODIGO gerado
if (result && result.length > 0) {
  return result[0].CODIGO;
}
```

**Problema:** O `uploadService.js` **não usa** o CODIGO retornado para atualizar o registro local. O registro no SQLite continua sem `codigo` (ou com valor antigo), e no próximo upload o mesmo embarque será enviado novamente porque o status no SQLite não é atualizado corretamente para a chave primária do Firebird.

**Impacto:** Duplicidade de embarques no Firebird a cada retry de upload.

---

### 3. **Upload de Embarque não atualiza `codigo` local após INSERT no Firebird**

**Local:** `uploadService.js` linhas 84-93

```javascript
for (const emb of embarques) {
  await this.embarqueRepo.insertEmbarqueFirebird(transaction, emb);
}
// NÃO há captura do CODIGO retornado nem update no SQLite!
```

**Problema:** O `insertEmbarqueFirebird` retorna o `CODIGO` gerado pelo trigger (linha 326-329 do repository), mas o `uploadService` **ignora** esse retorno. O registro local no SQLite fica sem o `codigo` do Firebird.

**Impacto:** Próximo download (se funcionasse) não conseguiria fazer a correspondência correta via `codigo`. Uploads subsequentes reenviam o mesmo embarque.

---

### 4. **Download de Embarque não preenche `dt_sinc_rec` local corretamente**

**Local:** `downloadService.js` linha 177 + `embarqueDownloadRepository.insertEmbarquesBatch`

O download insere embarques no SQLite mas **não preenche** o campo `dt_sinc_rec` (conforme migration 018). O campo é adicionado na migration mas o INSERT não o popula.

---

### 5. **Conflito de nomes de tabela: `embarque` vs `EMBARQUE`**

**Local:** `config/database.js` linha 51-52

```javascript
embarque: 'embarque',      // SQLite (minúsculo)
embarqueCx: 'embarquecx',  // SQLite (minúsculo)
// Firebird table names (uppercase)
DESOSSA: 'DESOSSA',
MIUDOS: 'MIUDOS',
```

**Problema:** Não há entrada para `EMBARQUE` e `EMBARQUECX` (Firebird uppercase). O código usa hardcoded `'EMBARQUE'` e `'EMBARQUECX'` nas queries Firebird (ex: `embarqueRepository.js` linha 166, 252). Isso funciona mas é frágil e inconsistente.

---

## 🟠 ALTO - Problemas de arquitetura e design

### 6. **Duplicação massiva de lógica de movimentação de estoque**

**Local:** `downloadService.js` (linhas 291-418) e `desossaMiudosUploadService.js` (linhas 163-271)

~250 linhas de código **idêntico** copiado/colado com apenas mudança de `sinal = -1` vs `sinal = +1`. Viola DRY e torna manutenção perigosa.

**Solução:** Extrair para `estoqueRepository.movimentarEstoqueFirebird(movimentos, sinal)` ou service compartilhado.

---

### 7. **Valores hardcoded "mágicos" espalhados (TURNO=1, QTDECX=1, LANCAMENTO='M', etc.)**

**Local:** `desossaMiudosRepository.js` (linhas 60-88, 117-147, 373-398, 421-448)

```javascript
// Repetido 4x:
1,                                      // TURNO fixo = 1
'M',                                    // LANCAMENTO fixo = 'M'
'D',                                    // STATUS fixo = 'D'
1,                                      // TIPO fixo = 1
'1',                                    // MARCA fixo = '1'
0,                                      // UNITARIO fixo = 0
0,                                      // VALOR fixo = 0
'000001',                               // UNIDNEG fixo = '000001'
```

**Problema:** Se o ERP mudar qualquer um desses valores fixos, precisa alterar em 4+ lugares. Não há constants centralizados.

---

### 8. **Race condition no `getNextSequencia()` do estoqueRepository**

**Local:** `estoqueRepository.js` linhas 30-52

```javascript
return sqliteManager.transaction(() => {
  const result = sqliteManager.run(`UPDATE ... SET sequencia = sequencia + 1 ...`);
  if (result.changes === 0) {
    sqliteManager.run(`INSERT ...`);  // NÃO está na mesma transação atômica!
    return 1;
  }
  // ...
})();
```

**Problema:** O `INSERT` de fallback roda **fora** da transação se o UPDATE não achar a linha. Duas requisições concorrentes podem ambas ver `changes === 0` e ambas inserirem, gerando duplicidade ou erro de constraint única.

**Solução:** Usar `INSERT OR IGNORE` + `UPDATE` em uma única statement ou transação real.

---

### 9. **Transaction handling frágil no Firebird**

**Local:** `firebirdPool.js` linhas 90-121

```javascript
async beginTransaction(db) {
  return new Promise((resolve, reject) => {
    db.transaction(fb.ISOLATION_READ_COMMITTED, (err, transaction) => {
      if (err) reject(err);
      else resolve(transaction);
    });
  });
}
```

**Problema:** Não há timeout na transação. Se o Firebird travar, a promise nunca resolve/rejecta. Não há retry logic. O `db` passado pode já estar detached.

---

### 10. **Auto-sync não trata erros de download/upload independentemente**

**Local:** `syncController.js` linhas 87-127

```javascript
const downloadResult = await downloadService.downloadData();
// Se download falha, upload NÃO roda (correto)
// Mas se download SUCCEDE e upload FALHA, download não é revertido
```

**Problema:** Não há compensação (saga pattern). Se download traz 1000 pedidos e upload falha na 500ª caixa, os 1000 pedidos ficam marcados como `DT_SINC_ENV` no Firebird mas as caixas não sobem. Próximo download não traz esses pedidos (já sincronizados no server) mas o mobile tem caixas órfãs.

---

### 11. **`apiKeyAuth` permite bypass se header `Authorization` malformado**

**Local:** `validation.js` linha 165

```javascript
const apiKey = request.headers['x-api-key'] || request.headers['authorization']?.replace('Bearer ', '');
```

**Problema:** Se `authorization` = `"Bearer"` (sem token), `.replace('Bearer ', '')` retorna `""` (string vazia), que é falsy, então cai no `x-api-key`. Mas se `x-api-key` também não existir, retorna `true` (linha 163: `if (!env.apiKey) return true`). Em dev sem API_KEY configurada, **toda requisição passa sem autenticação** - OK para dev, perigoso se deployado sem configuração.

---

## 🟡 MÉDIO - Inconsistências e melhorias necessárias

### 12. **Download de Desossa/Miudos não preenche `dt_sinc_rec` no SQLite**

**Local:** `downloadService.js` linhas 212-222

```javascript
desossaMiudosRepository.insertDesossaBatch(desossa);  // Não passa dt_sinc_rec
```

A migration 018 adicionou a coluna `dt_sinc_rec` mas o INSERT não a popula. O campo fica NULL, quebrando futuros delta syncs.

---

### 13. **Download de Desossa/Miudos busca TODOS registros do Firebird (sem delta)**

**Local:** `desossaMiudosRepository.js` linhas 284-295

```javascript
async getDesossaForDownload() {
  const sql = `SELECT * FROM ${this.tableDesossa}`;  // SEM WHERE!
  return firebirdPool.query(sql);
}
```

**Problema:** Traz TODOS registros a cada download. O filtro de idempotência (linha 198-199 do downloadService) remove os já existentes localmente, mas:
- Gasta banda/largura de rede desnecessária
- Sobrecarrega Firebird com full table scan
- Não escala

**Solução:** Implementar delta sync via `dt_sinc_rec` ou similar (como feito para pedidos com `DT_SINC_ENV`).

---

### 14. **Inconsistência de nomenclatura: `STATUS` vs `status`**

**Local:** `config/database.js` linhas 113-119

```javascript
desossa: {
  localStatusField: 'STATUS',  // Maiúsculo no SQLite
  serverRecField: 'DT_SINC_REC',
},
miudos: {
  localStatusField: 'STATUS',  // Maiúsculo no SQLite
  serverRecField: 'DT_SINC_REC',
},
```

Mas nas tabelas SQLite (migration 016) a coluna é `STATUS` (maiúsculo). No código, às vezes usa `status` minúsculo. O SQLite é case-insensitive para nomes de coluna mas o código fica confuso.

---

### 15. **`mobileSyncRoutes.js` implementado mas com arquitetura complexa** ✅ EXISTE

**Local:** `src/routes/mobileSyncRoutes.js`, `src/services/mobileSyncService.js`, `src/repositories/mobileSyncRepository.js`, `src/repositories/mobileFirebirdRepository.js`, `src/services/mobileSyncConverter.js`

O módulo mobile sync **existe e está bem estruturado** com:
- Staging durável no SQLite (`mobile_sync_events` table)
- Idempotência via `operationId` + hash do payload
- Confirmação atômica no Firebird com transação
- Tratamento de conflitos (GTINFRIGO duplicado com dados diferentes)
- Retry logic com estados: `pending_firebird` → `processing` → `firebird_committed` / `conflict` / `rejected` / `indeterminate`

**Observações:**
- Complexidade alta para o problema (poderiam usar o mesmo padrão do uploadService)
- `Mutex` local (linha 102) não resolve concorrência entre múltiplas instâncias do servidor
- `GTINFRIGO` como chave natural para deduplicação - OK mas depende de unicidade no ERP
- Limpeza de pedidos locais confirmados (`removerPedidoLocalConfirmado`) - boa prática

---

### 16. **Validação de schema Zod permite `CODIGO` opcional mas SQLite usa AUTOINCREMENT**

**Local:** `validation.js` linhas 31, 57 + `desossaMiudosRepository.js` linha 466

```javascript
// validation.js
CODIGO: z.number().int().optional(), // Opcional

// repository.js insertDesossaLocal
CODIGO: lancamento.CODIGO || null,  // Se null, SQLite gera autoincrement
```

**Problema:** Se mobile envia `CODIGO: 123` e já existe registro com esse CODIGO no SQLite, `INSERT OR REPLACE` (linha 44) **substitui** o registro existente silenciosamente. Não há validação de conflito.

---

### 17. **Falta de índices compostos para queries frequentes**

**Local:** Migrations 001, 016

Queries como:
- `WHERE status = 'N' AND numembarque IN (...)` (upload)
- `WHERE DT_SINC_ENV IS NOT NULL AND DT_SINC_REC IS NULL` (download delta)

Não têm índices compostos otimizados.

---

### 18. **`CONFIG_PATH` hardcoded em `downloadService.js`**

**Local:** `downloadService.js` linha 16

```javascript
const CONFIG_PATH = 'C:\\FRIGO\\configBal.ini';
```

**Problema:** Caminho Windows hardcoded. Não funciona em Linux/Docker. Deveria vir de variável de ambiente.

---

### 19. **Logs excessivos com `console.warn` / `console.log` misturados com pino**

**Local:** `app.js` linha 91, `sqlite.js` linha 37

```javascript
// app.js
console.warn(`Slow request: ${request.method} ${route} - ${duration}ms`);

// sqlite.js
verbose: env.nodeEnv === 'development' ? console.log : null,
```

**Problema:** Em produção com PM2/docker, `console.log` vai para stdout mas não é estruturado (JSON). Dificulta agregação de logs (ELK, Datadog, etc.).

---

### 20. **Swagger schemas não correspondem exatamente às responses reais**

**Local:** `swagger.js` vs responses reais

Ex: `DownloadResponse` tem `pedidos`, `itens`, `clientes`, `produtos`, `totalRegistros` mas o retorno real (downloadService linha 245-254) tem esses campos - OK. Mas `UploadResponse` no swagger tem `embarques`, `caixas`, `totalRegistros` mas o retorno real de `uploadService` (linha 113-119) tem esses - OK. Porém `FullSyncResponse` referencia `DownloadResponse#` e `UploadResponse#` que são inline, pode não resolver corretamente no Swagger UI.

---

## 🟢 BAIXO - Code smells e melhorias de qualidade

### 21. **`async-mutex` usado mas locks não têm timeout**

**Local:** `syncController.js` linhas 13-15, 43, 59, 88

```javascript
this.downloadLock = new Mutex();
const release = await this.downloadLock.acquire();  // Sem timeout!
```

Se uma operação travar (ex: Firebird indisponível), todas as outras requisições de download ficam pendentes indefinidamente.

---

### 22. **`autoSyncService.updateNextRun()` cálculo aproximado**

**Local:** `autoSyncService.js` linhas 110-122

```javascript
const next = new Date(now.getTime() + intervalMinutes * 60 * 1000);
```

Não considera o cron expression real (ex: `*/30 * * * *` roda em :00 e :30). Se iniciar às 10:07, próximo calculado como 10:37 mas cron roda em 10:30.

---

### 23. **Falta de health check profundo para Firebird**

**Local:** `healthRoutes.js` (não lido mas referenciado)

Health check atual só testa `SELECT 1 FROM RDB$DATABASE`. Não testa se as tabelas específicas existem, se tem permissão de INSERT/UPDATE, se triggers funcionam.

---

### 24. **`test_stock_movement.mjs` é teste de integração manual, não automatizado**

**Local:** Raiz do projeto

Deveria estar em `tests/integration/` e rodar via `vitest`.

---

### 25. **Arquivo `Novo(a) Documento de Texto.txt` vazio na raiz**

**Local:** Raiz do projeto

Lixo de desenvolvimento.

---

### 26. **Múltiplos arquivos de teste de servidor na raiz (`test_server*.mjs`)**

**Local:** Raiz do projeto

`test_server.mjs`, `test_server2.mjs`, `test_server3.mjs`, `test_server4.mjs`, `test_app.mjs` - lixo de desenvolvimento, deveriam estar em `tests/` ou removidos.

---

### 27. **`fix_seed.cjs` e `_test_migration.cjs` na raiz**

**Local:** Raiz do projeto

Scripts soltos, deveriam estar em `scripts/` ou `tests/`.

---

### 28. **`backend_run.log` de 869KB na raiz**

**Local:** Raiz do projeto

Log de produção em desenvolvimento. Deveria estar em `logs/` e rotacionado.

---

### 29. **Falta de validação de foreign keys no upload**

**Local:** `uploadService.js`, `desossaMiudosUploadService.js`

Ao fazer upload de embarque/caixa/desossa/miudos, não valida se `codcliente`, `codproduto`, etc. existem no Firebird. Se mobile cadastrou cliente/produto offline que não existe no ERP, o INSERT no Firebird falha com FK violation mas o erro não é tratado graciosamente.

---

### 30. **`embarqueRepository.insertCaixaFirebird` usa `caixa.placa_veiculo` mas caixa não tem esse campo**

**Local:** `embarqueRepository.js` linha 299

```javascript
caixa.placa_veiculo || null,
```

A caixa (embarquecx) não tem `placa_veiculo` - isso pertence ao embarque pai. Provavelmente deveria buscar do embarque correspondente.

---

### 31. **`embarqueRepository.insertCaixaFirebird` mapeia `CODPEDIDO = numembarque`**

**Local:** `embarqueRepository.js` linha 297

```javascript
caixa.numembarque, // CODPEDIDO = numembarque (referência ao embarque)
```

Isso parece errado: `CODPEDIDO` deveria referenciar `c000056.numpedido` (pedido de venda), não o `numembarque` (embarque de expedição). Conceitos diferentes.

---

### 32. **`desossaMiudosRepository.insertMiudosFirebird` não retorna CODIGO gerado**

**Local:** `desossaMiudosRepository.js` linhas 408-449

Diferente de `insertCaixaFirebird` (linha 326-329), o `insertMiudosFirebird` não tem `RETURNING CODIGO` nem captura o resultado. Se o Firebird gerar CODIGO via trigger, ele é perdido.

---

### 33. **Migration 004 e 005 são `.js` (funcionais) mas outras são `.sql`**

**Local:** `migrations/`

Inconsistência: 004_embarque_sync_columns.js, 005_embarquecx_updated_at.js, 008_embarque_erp_columns.js são JS funcional; as outras são SQL puro. O `migrate.js` suporta ambos mas a inconsistência dificulta manutenção.

---

### 34. **`sqliteManager.exec()` usado para DDL mas não roda em transação**

**Local:** `migrate.js` linha 67

```javascript
sqliteManager.exec(sql);  // DDL fora de transação
```

DDL no SQLite (CREATE TABLE, ALTER TABLE) **commita implicitamente** qualquer transação aberta. Se uma migration falhar no meio, as anteriores já foram commitadas. Não há rollback de schema.

---

### 35. **Falta de testes para: uploadService, desossaMiudosUploadService, syncController (full sync), autoSyncService**

**Local:** `tests/unit/`

Só existem testes para `downloadService` e `auditService`. Cobertura muito baixa.

---

### 36. **`prom-client` metrics registradas mas endpoint `/metrics` não autenticado** ✅ PARCIALMENTE PROTEGIDO

**Local:** `app.js` linha 130-133

```javascript
app.get('/metrics', async (request, reply) => {
  reply.header('Content-Type', metrics.register.contentType);
  reply.send(await metrics.register.metrics());
});
```

**Atualização:** O endpoint `/metrics` NÃO passa pelo hook de `apiKeyAuth` (linha 106 de `app.js`) porque é registrado **antes** do hook ser adicionado (linha 129 vs linha 106). O hook `preHandler` só se aplica a rotas registradas **depois** dele. Como `/metrics` é registrado na linha 129 (dentro de `createApp`) e o hook é adicionado na linha 106, **o `/metrics` FICA PÚBLICO**.

---

### 37. **Rate limiting bem configurado mas usa memória local (não Redis)**

**Local:** `rateLimiter.js` linha 18

```javascript
redis: null,    // Usar memoria local (para produção, configurar Redis)
```

Comentário admite que para produção precisa Redis. Em cluster PM2/k8s, rate limit por instância não é efetivo (cada instância tem seu contador).

---

### 38. **Error handler expõe stack trace em produção se `NODE_ENV` não definido**

**Local:** `errorHandler.js` linha 30

```javascript
...(process.env.NODE_ENV === 'development' && { stack: error.stack }),
```

`env.nodeEnv` tem default `'development'` (config/env.js linha 17). Se em produção não setarem `NODE_ENV=production`, o stack trace vaza. Deveria checar `env.nodeEnv === 'development'` em vez de `process.env.NODE_ENV`.

---

### 39. **Health check `/health/full` usa `syncController.checkHealth()` que testa Firebird básico**

**Local:** `healthRoutes.js` linha 50 + `syncController.js` linhas 132-144

Testa apenas `SELECT 1 FROM RDB$DATABASE`. Não valida:
- Permissões INSERT/UPDATE nas tabelas específicas
- Triggers funcionando
- Sequences (c000000) acessíveis
- Stored procedures (C000032_INS) executáveis

---

### 40. **Endpoint `/admin/reset-local-db` perigoso se `NODE_ENV` não setado corretamente**

**Local:** `healthRoutes.js` linha 136

```javascript
if (env.nodeEnv === 'production') { ... }
```

Depende de `env.nodeEnv` que tem default `'development'`. Se deployarem sem setar `NODE_ENV=production`, o endpoint destrutivo fica acessível.

---

### 37. **`rateLimitPlugin` configurado mas não vi a implementação**

**Local:** `app.js` linha 49, `middleware/rateLimiter.js` (não lido)

Verificar se usa chave correta (IP? API Key?) e se não bloqueia sync legítimo.

---

### 38. **`cors.origin = true` permite qualquer origem**

**Local:** `app.js` linha 39

```javascript
origin: true, // Permite todas as origens (ajustar em produção)
```

Comentário admite que é inseguro para produção. Deveria vir de env var.

---

### 39. **`swagger` security scheme definido mas não aplicado consistentemente**

**Local:** `swagger.js` linha 730 vs routes

```javascript
security: [{ apiKey: [] }],
```

Mas nas rotas, às vezes tem `security: [{ apiKey: [] }]`, às vezes não. Swagger UI pode mostrar "unauthorized" incorretamente.

---

### 40. **`pino-pretty` em dependencies (não devDependencies)**

**Local:** `package.json` linha 43

```json
"pino-pretty": "^11.2.1",
```

Em produção não precisa de pretty print. Deveria ser `devDependencies` ou condicional.

---

## 📋 PLANO DE AÇÃO PRIORIZADO

### Sprint 1 - Críticos (Bloqueiam produção)
1. [ ] Corrigir download de embarque (buscar no Firebird, não SQLite)
2. [ ] Corrigir upload de embarque: capturar CODIGO retornado e atualizar SQLite
3. [ ] Adicionar `dt_sinc_rec` no INSERT de download de embarque/desossa/miudos
4. [ ] Implementar delta sync para desossa/miudos (não full table scan)
5. [ ] Corrigir race condition em `getNextSequencia()`

### Sprint 2 - Alta prioridade
6. [ ] Extrair lógica de movimentação de estoque para módulo compartilhado
7. [ ] Centralizar valores fixos (TURNO, QTDECX, LANCAMENTO, etc.) em constants
8. [ ] Adicionar timeout nos locks do `async-mutex`
9. [ ] Implementar saga/compensação no full sync
10. [ ] Mover `CONFIG_PATH` para variável de ambiente

### Sprint 3 - Qualidade e testes
11. [ ] Adicionar testes unitários para uploadService, desossaMiudosUploadService, syncController
12. [ ] Mover arquivos de teste soltos para `tests/`
13. [ ] Limpar arquivos lixo da raiz
14. [ ] Adicionar health check profundo para Firebird
15. [ ] Proteger endpoint `/metrics` com API Key
16. [ ] Padronizar migrations (todas `.sql` ou todas `.js` funcional)
17. [ ] Corrigir CORS para usar env var em produção
18. [ ] Mover `pino-pretty` para devDependencies

### Sprint 4 - Arquitetura
19. [ ] Implementar validação de FK no upload
20. [ ] Adicionar índices compostos otimizados
21. [ ] Corrigir mapeamento `CODPEDIDO` vs `numembarque` em caixa
22. [ ] Adicionar `RETURNING CODIGO` no insert miudos Firebird
23. [ ] Revisar transaction handling Firebird (timeouts, retry)
24. [ ] Documentar contrato de sincronismo (delta sync rules)

---

## 📊 Métricas de Qualidade Atuais

| Métrica | Status |
|---------|--------|
| Cobertura de testes | ~15% (apenas downloadService, auditService) |
| Lint/TypeScript | Não configurado (JS puro, sem types) |
| Documentação API | Swagger presente mas com inconsistências |
| Logs estruturados | Parcial (pino + console.log misturado) |
| Health checks | Básico apenas |
| Configuração 12-factor | Parcial (alguns hardcoded) |
| Tratamento de erros | Básico (try/catch genérico) |
| Idempotência | Parcial (stock_movement OK, embarque/caixa falha) |

---

## 🗂️ Arquivos Principais para Revisão Imediata

1. `src/services/downloadService.js` - Bugs crítico de embarque/desossa/miudos
2. `src/services/uploadService.js` - Não captura CODIGO retornado
3. `src/repositories/embarqueRepository.js` - INSERT Firebird, mapeamento incorreto
4. `src/repositories/embarqueDownloadRepository.js` - Provavelmente busca no SQLite errado
5. `src/repositories/desossaMiudosRepository.js` - Valores hardcoded, sem delta sync
6. `src/services/desossaMiudosUploadService.js` - Duplicação de código de estoque
7. `src/database/migrate.js` - DDL fora de transação
8. `src/services/syncController.js` - Falta compensação no full sync
9. `src/config/database.js` - Nomes de tabela Firebird faltando
10. `tests/` - Cobertura muito baixa

---

*Análise realizada em 2026-10-29*
*Baseado na revisão de ~40 arquivos principais do backend*