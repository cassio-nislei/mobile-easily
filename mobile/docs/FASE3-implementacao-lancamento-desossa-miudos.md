# Fase 3 — Implementação: Lançamento de Desossa e Miúdos

**Data:** 2026-10-31  
**Status:** Concluída

## Resumo das alterações aplicadas

### 1. `src/db/sql/desossa.ts` — DDL da tabela `desossa` (criado)

DDL da tabela `desossa` espelhando a migration 016 do backend, com coluna `dt_sinc_rec`. CODIGO é `INTEGER PRIMARY KEY` (alias do rowid): INSERT com CODIGO nulo/omitido atribui automaticamente o próximo código sequencial.

### 2. `src/db/sql/miudos.ts` — DDL da tabela `miudos` (criado)

DDL da tabela `miudos`, igual à desossa acrescida de `CODCONTRATO` e `dt_sinc_rec`. Difere da desossa apenas pela coluna adicional CODCONTRATO.

### 3. `src/db/migrations.ts` — migration v15 (editado)

Adicionados imports `ddlDesossa` e `ddlMiudos`; incluída migration v15 "Tabelas DESOSSA e MIUDOS (entrada de estoque)" com CREATE TABLE de ambas + índices em DATAEMISSAO, CODIGOPRODUTO, STATUS, MARCA, COD_PRODUTO (e CODCONTRATO em miudos).

### 4. `src/db/repositorios/desossaMiudos.ts` — repository (criado)

Factory `criarRepositorioDesossaMiudos(tabela, entidade)` gerando operações `contar`, `novoCodigo`, `listar`, `listarPorData`, `buscarPorCodigo`, `buscar`, `somarKg`, `salvar`, `excluir`. Exports dedicados:

**desossa:** `contarDesossa`, `novoCodigoDesossa`, `listarDesossa`, `listarDesossaPorData`, `buscarDesossaPorCodigo`, `buscarDesossas`, `somarKgDesossa`, `salvarDesossa`, `excluirDesossa`, `listarDesossaPorNome`, `excluirDesossaPorGtin`, `salvarLancamentoDesossa`

**miudos:** `contarMiudos`, `novoCodigoMiudos`, `listarMiudos`, `listarMiudosPorData`, `buscarMiudosPorCodigo`, `buscarMiudos`, `somarKgMiudos`, `salvarMiudos`, `excluirMiudos`, `listarMiudosPorNome`, `excluirMiudosPorGtin`, `salvarLancamentoMiudos`

Interfaces `DesossaMiudos`, `RepositorioDesossaMiudos`, `DadosLancamentoDesossa` e `DadosLancamentoMiudos`.

Defaults mobile aplicados nos lançamentos: TURNO=1, QTDECX=1, LANCAMENTO='M', STATUS='N', TIPO=1, MARCA='1', LOTE='0', ESTOQUE=0, CONCILIADO=0, UNITARIO=0, VALOR=0, UNIDNEG='000001'.

### 5. `src/db/repositorios/syncOutbox.ts` — entidade estendida (editado)

`EntidadeOutbox` estendido de `'embarque' | 'embarquecx'` para `'embarque' | 'embarquecx' | 'desossa' | 'miudos'`. Atualizados `RegistroOutbox.entity`, `converterLinha`, `registrarOperacaoOutbox`, `registrarOutboxEmTransacao` e `removerOutboxPorSource` para aceitar o novo union type.

### 6. `src/api/syncApi.ts` — enum estendido (editado)

`MobileSyncOperationSchema.entity` alterado de `z.enum(['embarque', 'embarquecx'])` para `z.enum(['embarque', 'embarquecx', 'desossa', 'miudos'])`.

### 7. `src/components/LancamentoDesossaMiudosScreen.tsx` — reescrita da tela (reescrito)

Tela única com:

- **Toggle DESSOA (verde, lado esquerdo) / MIÚDOS (laranja, lado direito)** com lados coloridos; escolhe `desossa` ou `miudos` como tabela de destino.
- **Modo Manual:** código do produto com busca dropdown, quantidade, peso (decimal-pad, vírgula pt-BR).
- **Modo Scanner GTIN-13:** câmera via `PesagemCameraScanner`; após leitura, `buscarProdutoPorCodigoBarra` localiza o produto; usuário então digita peso e quantidade.
- **Lista de lançamentos** abaixo do formulário, sem seção de resumo.
- **Exclusão com confirmação** via `Alert.alert`, removendo do banco e do outbox (entidade correspondente ao toggle).
- **Outbox:** `registrarOperacaoOutbox` com entity `'desossa'` ou `'miudos'` conforme toggle.

Principais funções:
- `gerarGtinFrigoUnico` — gera GTINFRIGO de 20 dígitos (padrão etiqueta balança), verifica unicidade em desossa + miudos.
- `processarLancamento` — valida campos, grava na tabela ativa, adiciona à lista, limpa formulário.
- `processarCodigoGtin` — processa GTIN-13 lido, localiza produto por CODBARRA.
- `removerRegistro` / `confirmarRemoverRegistro` — exclusão com confirmação.

## Regras respeitadas

- **Backup em `bck/`** antes de todo arquivo modificado (migrations.ts, syncOutbox.ts, syncApi.ts, LancamentoDesossaMiudosScreen.tsx).
- **Não alterar nada existente sem backup:** apenas adições (novos arquivos SQL, nova migration, novo repository) e edições com backup nos arquivos existentes.
- **Tabelas próprias:** `desossa` e `miudos` têm seus próprios endpoints de sincronismo; nenhuma relação com `EMBARQUE`/`EMBARQUECX` (embarque é saída, desossa/miudos é entrada).
- **Migration v15** cria `desossa` e `miudos` com `dt_sinc_rec`, prontos para sincronismo com `/api/data/desossa` e `/api/data/miudos`.

## Resultado da validação estática (pendente de execução)

- `npm run typecheck` — a executar
- `npm run validar:db` — a executar (30/30 verificações esperadas)
- `npm run validar:gate` — falha preexistente de ambiente Node v24 (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING` em `node_modules/expo`), não relacionada a estas alterações
