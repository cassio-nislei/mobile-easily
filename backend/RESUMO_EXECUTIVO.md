# Resumo Executivo - Análise do Backend Pesagem Expedição

## 🎯 Conclusão Principal

**O projeto NÃO está pronto para produção.** Existem **4 bugs críticos** que causam perda de integridade de dados, duplicidade e falhas silenciosas no sincronismo bidirecional Firebird ↔ SQLite.

---

## 🔴 TOP 4 BUGS CRÍTICOS (Corrigir ANTES de qualquer deploy)

| # | Bug | Arquivo | Impacto |
|---|-----|---------|---------|
| 1 | **Download de Embarque busca no SQLite local em vez do Firebird** | `embarqueDownloadRepository.js:209,218` | Não traz dados do ERP; full table scan sem filtro `TIPO='S'` |
| 2 | **Upload de Embarque não captura `CODIGO` gerado pelo Firebird** | `uploadService.js:84-93` + `embarqueRepository.js:326-329` | Duplicidade de embarques a cada retry; perda de rastreabilidade |
| 3 | **Download não preenche `dt_sinc_rec` em embarque/desossa/miudos** | `embarqueDownloadRepository.js:102,165` + `downloadService.js:212-222` | Quebra delta sync futuro; reprocessa tudo a cada download |
| 4 | **Race condition em `getNextSequencia()` (estoque)** | `estoqueRepository.js:30-52` | Duplicidade de sequência C000032_INS; erro de constraint única |

---

## 📊 Estado Atual do Projeto

| Área | Status | Comentário |
|------|--------|------------|
| **Arquitetura geral** | ✅ Boa | Separação clara: routes → services → repositories → config |
| **Download (Firebird→SQLite)** | 🔴 Quebrado | Embarque/Desossa/Miudos não funcionam corretamente |
| **Upload (SQLite→Firebird)** | 🟡 Parcial | Embarque falha; Desossa/Miudos OK mas duplicam lógica |
| **Mobile Sync (Outbox)** | ✅ Funcional | Bem implementado com staging, idempotência, retry |
| **Auto-sync** | 🟡 Funciona | Mas sem compensação (saga) se download OK + upload falha |
| **Testes** | 🔴 Crítico | ~15% cobertura (apenas downloadService, auditService) |
| **Documentação API** | 🟡 Parcial | Swagger presente mas com inconsistências |
| **Configuração/Deploy** | 🟡 Parcial | Alguns hardcoded paths, NODE_ENV default perigoso |

---

## 💰 Esforço Estimado para Correção

| Prioridade | Tarefas | Esforço | Risco se não corrigir |
|------------|---------|---------|----------------------|
| **P0 - Crítico** | 4 bugs acima + delta sync desossa/miudos | ~2-3 dias | **Perda de dados, duplicidade, auditoria inválida** |
| **P1 - Alto** | DRY estoque, constants, timeouts locks, saga pattern | ~3-5 dias | Instabilidade, manutenção difícil |
| **P2 - Médio** | Testes (alvo 70%), limpeza arquivos, health checks | ~2-3 dias | Regressões não detectadas |
| **P3 - Baixo** | Swagger, logs, CORS, metrics auth, TypeScript | ~2-3 dias | Qualidade de vida, observabilidade |

**Total estimado: 2-3 semanas para produção-ready**

---

## 🚀 Plano de Ação Imediato (Próximos 2-3 dias)

### Dia 1: Corrigir Download de Embarque/Desossa/Miudos
```bash
# 1. EmbarqueDownloadRepository.getEmbarquesForDownload()
#    - Mudar query para: SELECT * FROM EMBARQUE WHERE TIPO = 'S'
#    - Usar tableNames.EMBARQUE (criar constante) não tableNames.embarque

# 2. EmbarqueDownloadRepository.getEmbarqueCxForDownload()
#    - Mudar query para: SELECT * FROM EMBARQUECX WHERE TIPO = 'S'

# 3. DownloadService: garantir dt_sinc_rec preenchido no INSERT
#    - Verificar embarqueDownloadRepository.insertEmbarquesBatch linha 102
#    - Verificar desossaMiudosRepository.insertDesossaBatch/MiudosBatch
```

### Dia 2: Corrigir Upload de Embarque + Race Condition
```bash
# 1. uploadService.js: capturar CODIGO retornado e UPDATE no SQLite
#    const codigo = await this.embarqueRepo.insertEmbarqueFirebird(transaction, emb);
#    if (codigo) await this.embarqueRepo.updateEmbarqueCodigoLocal(emb.numembarque, codigo);

# 2. estoqueRepository.getNextSequencia(): fix race condition
#    Usar INSERT OR IGNORE + UPDATE em transação atômica única
```

### Dia 3: Delta Sync + Testes Mínimos
```bash
# 1. Implementar WHERE DT_SINC_REC > ? no getDesossaForDownload/getMiudosForDownload
# 2. Adicionar testes unitários para uploadService, desossaMiudosUploadService
# 3. Testar fluxo completo: download → mobile cria → upload → download
```

---

## 📁 Arquivos que PRECISAM ser alterados (Ordem de prioridade)

1. `src/repositories/embarqueDownloadRepository.js` - **CRÍTICO**
2. `src/services/uploadService.js` - **CRÍTICO**
3. `src/repositories/embarqueRepository.js` - **CRÍTICO** (adicionar updateEmbarqueCodigoLocal)
4. `src/repositories/estoqueRepository.js` - **CRÍTICO** (race condition)
5. `src/services/downloadService.js` - **ALTO** (dt_sinc_rec)
6. `src/repositories/desossaMiudosRepository.js` - **ALTO** (delta sync, constants)
7. `src/services/desossaMiudosUploadService.js` - **ALTO** (DRY estoque)
8. `src/services/syncController.js` - **MÉDIO** (saga pattern)
9. `src/config/database.js` - **MÉDIO** (adicionar EMBARQUE/EMBARQUECX Firebird)
10. `tests/` - **MÉDIO** (expandir cobertura)

---

## ✅ Checklist de Validação Pós-Correção

- [ ] Download traz embarques do Firebird (TIPO='S') e preenche dt_sinc_rec
- [ ] Upload de embarque captura CODIGO e atualiza SQLite local
- [ ] Re-upload do mesmo embarque NÃO duplica no Firebird
- [ ] Download de desossa/miudos usa delta sync (não full scan)
- [ ] Sequência C000032_INS não duplica sob concorrência
- [ ] Full sync: se upload falha, download não fica "órfão" (compensação)
- [ ] Testes unitários passam para download, upload, desossa/miudos
- [ ] Health check valida permissões reais no Firebird
- [ ] `/metrics` protegido por API Key
- [ ] `NODE_ENV=production` bloqueia `/admin/reset-local-db`

---

## 📞 Próximos Passos Recomendados

1. **Imediato:** Criar branch `fix/critical-sync-bugs` e aplicar correções P0
2. **Esta semana:** Code review das correções + testes de integração manual
3. **Próxima semana:** Expandir testes automatizados (alvo 70% cobertura)
4. **Sprint seguinte:** Refatoração arquitetural (DRY, constants, saga)
5. **Deploy:** Apenas após validação completa em ambiente de homologação

---

*Análise realizada em 2026-10-29*  
*Baseado em revisão de ~45 arquivos do backend Node.js/Fastify*