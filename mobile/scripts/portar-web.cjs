/**
 * Script one-shot de migração do protótipo web (frontend/) para o app mobile.
 * Executado uma única vez na conversão React Web -> React Native (FASE 1/2).
 *
 * O que faz:
 * 1. Copia verbatim os arquivos que portam sem nenhuma alteração:
 *    types, 8 repositórios, api/embarqueApi, hooks/useConnection e o
 *    parser de etiquetas (syncApi/dataApi/index/useSync foram adaptados
 *    após a porta — ver "NÃO copia" abaixo).
 * 2. Converte os 12 .sql do web em módulos .ts (template literal),
 *    substituindo os imports `?raw` do Vite (inexistentes no Metro).
 * 3. Copia os 9 SVGs dos ícones para mobile/assets/icones/
 *    (consumidos via react-native-svg-transformer).
 *
 * NÃO copia (reescritos à mão): db/database.ts (expo-sqlite), db/migrations.ts
 * (imports), api/client.ts (3 patches de runtime RN), utils/offlineQueue.ts
 * (AsyncStorage/NetInfo), App.tsx, components/* e index.css — e, desde a
 * validação da porta, também os 4 abaixo, que ERAM verbatim e foram adaptados
 * (não recopie sem revisar):
 *   - api/syncApi.ts   — ganhou o objeto `syncApi` de fato (o web importa
 *     { download, upload, fullSync } soltos; o useSync RN usa o namespace);
 *   - api/dataApi.ts   — interface → type alias nos List*Params (o TS 6 exige
 *     index signature implícita p/ atribuir ao ListParams do buildQuery);
 *   - api/index.ts     — `export *` → `export * as` (o TS 6 reprova os
 *     re-exports ambíguos SyncInfo/getSyncInfo/Pagination — bug latente do
 *     web, que nunca viu porque o Vite não typechecka);
 *   - hooks/useSync.ts — acompanhou o namespace syncApi.
 *
 * Uso: node scripts/portar-web.cjs  (a partir de mobile/, ou de qualquer lugar)
 */
const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const WEB = path.resolve(RAIZ, '..', 'frontend', 'src');
const MOBILE = path.resolve(RAIZ, 'src');
const WEB_ASSETS = path.resolve(RAIZ, '..', 'frontend', 'assets', 'icones');
const MOBILE_ASSETS = path.resolve(RAIZ, 'assets', 'icones');

function garantirPasta(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------------------------------------------------------------------------
// 1. Cópias verbatim — arquivos cujo conteúdo é idêntico no web e no mobile
// ---------------------------------------------------------------------------
const VERBATIM = [
  'types.ts',
  'db/repositorios/configuracoes.ts',
  'db/repositorios/estoque.ts',
  'db/repositorios/clientes.ts',
  'db/repositorios/produtos.ts',
  'db/repositorios/pedidos.ts',
  'db/repositorios/pedidosView.ts',
  // embarques.ts tem adaptação mobile: grava o outbox SQLite atomicamente.
  'db/repositorios/embarquescx.ts',
  'db/repositorios/erpDefaults.ts',
  'api/embarqueApi.ts',
  'utils/etiquetaBalanca.ts',
  'hooks/useConnection.ts',
];

function copiarVerbatim() {
  let n = 0;
  for (const relativo of VERBATIM) {
    const origem = path.join(WEB, relativo);
    const destino = path.join(MOBILE, relativo);
    garantirPasta(path.dirname(destino));
    fs.copyFileSync(origem, destino);
    console.log(`verbatim: ${relativo}`);
    n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// 2. .sql -> .ts — conteúdo integral do SQL em template literal
// ---------------------------------------------------------------------------

// Gerador puro (reutilizado pelo conferir-paridade.cjs — uma única
// implementação do formato). Escape para dentro de template literal.
// (Verificado previamente que os .sql não contêm backticks nem ${ — o
// escape é só cinto de segurança.)
function gerarTsDeSql(arquivo, conteudo) {
  const sql = conteudo
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$\{/g, '\\${');
  return `/**\n * Conteúdo 1:1 de frontend/src/db/sql/${arquivo} (protótipo web).\n * Convertido mecanicamente para módulo TS — o SQL não foi alterado.\n */\nexport default \`${sql}\`;\n`;
}

function converterSql() {
  const pastaOrigem = path.join(WEB, 'db', 'sql');
  const pastaDestino = path.join(MOBILE, 'db', 'sql');
  garantirPasta(pastaDestino);

  let n = 0;
  for (const arquivo of fs.readdirSync(pastaOrigem)) {
    if (!arquivo.endsWith('.sql')) continue;
    const conteudo = fs.readFileSync(path.join(pastaOrigem, arquivo), 'utf8');
    fs.writeFileSync(
      path.join(pastaDestino, arquivo.replace(/\.sql$/, '.ts')),
      gerarTsDeSql(arquivo, conteudo),
    );
    console.log(`sql->ts:   db/sql/${arquivo.replace(/\.sql$/, '.ts')}`);
    n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// 3. SVGs dos ícones (HomeScreen) — copiados para assets/icones/
// ---------------------------------------------------------------------------
function copiarSvgs() {
  garantirPasta(MOBILE_ASSETS);
  let n = 0;
  for (const arquivo of fs.readdirSync(WEB_ASSETS)) {
    if (!arquivo.endsWith('.svg')) continue;
    fs.copyFileSync(path.join(WEB_ASSETS, arquivo), path.join(MOBILE_ASSETS, arquivo));
    console.log(`svg:       assets/icones/${arquivo}`);
    n++;
  }
  return n;
}

// ---------------------------------------------------------------------------
// Exportado para o conferir-paridade.cjs (mesma lista + mesmo gerador = uma
// única fonte de verdade sobre o que é verbatim). A migração em si continua
// one-shot: só executa quando chamado diretamente.
module.exports = { VERBATIM, gerarTsDeSql };

if (require.main === module) {
  const copias = copiarVerbatim();
  const sqls = converterSql();
  const svgs = copiarSvgs();
  console.log(`\nConcluído: ${copias} arquivos verbatim, ${sqls} .sql convertidos, ${svgs} SVGs copiados.`);
}
