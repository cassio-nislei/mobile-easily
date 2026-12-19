/**
 * Smoke test do parser de etiqueta da balança (src/utils/etiquetaBalanca.ts)
 * em Node — transpila o módulo TS com o esbuild (dependência do Vite) e
 * valida o padrão de 20 dígitos lido pelo scanner de código de barras.
 *
 * Uso: npm run smoke:etiqueta
 */
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Transpila o parser (o mesmo arquivo que o app importa) para um módulo ES temporário
const dirTemp = mkdtempSync(join(tmpdir(), 'etiqueta-'));
const caminhoSaida = join(dirTemp, 'etiquetaBalanca.mjs');
try {
  execSync(`npx esbuild src/utils/etiquetaBalanca.ts --format=esm --outfile="${caminhoSaida}"`, {
    stdio: 'pipe',
  });
  // No Windows, import() de caminho absoluto exige URL file://
  const { interpretarEtiquetaBalanca } = await import(pathToFileURL(caminhoSaida).href);

  const iguais = (veio, esperado, campo) => {
    if (veio !== esperado) throw new Error(`${campo}: esperado ${esperado}, veio ${veio}`);
  };

  // 1. Exemplo do padrão: 000017 01 1790 2309 1538
  const ano = new Date().getFullYear();
  const et = interpretarEtiquetaBalanca('00001701179023091538');
  if (!et) throw new Error('código válido retornou null');
  iguais(et.CODPRODUTO, '000017', 'CODPRODUTO');
  iguais(et.QTDE, 1, 'QTDE');
  iguais(et.PESOKG, 17.9, 'PESOKG');
  iguais(et.DATAPRODUCAO, `${ano}-09-23`, 'DATAPRODUCAO');
  iguais(et.ALEATORIO, '1538', 'ALEATORIO');
  console.log(`✓ Exemplo do padrão: produto 000017, qtde 1, 17,90 kg, produção ${et.DATAPRODUCAO}, aleatório 1538`);

  // 1b. Novo padrão de 22 dígitos (ddmmaa na data): 000075 04 1874 200826 1001
  const et22 = interpretarEtiquetaBalanca('0000750418742008261001');
  if (!et22) throw new Error('código de 22 dígitos válido retornou null');
  iguais(et22.CODPRODUTO, '000075', 'CODPRODUTO (22 dígitos)');
  iguais(et22.QTDE, 4, 'QTDE (22 dígitos)');
  iguais(et22.PESOKG, 18.74, 'PESOKG (22 dígitos)');
  iguais(et22.DATAPRODUCAO, `${new Date().getFullYear()}-08-20`, 'DATAPRODUCAO (22 dígitos)');
  iguais(et22.ALEATORIO, '1001', 'ALEATORIO (22 dígitos)');
  console.log('✓ Padrão de 22 dígitos: produto 000075, qtde 4, 18,74 kg, produção 20/08, aleatório 1001');

  // 2. Peso com casas decimais (0500 = 5 kg, 0075 = 0,75 kg) e outro produto/turno
  const et5 = interpretarEtiquetaBalanca('00001701050031121538');
  if (!et5) throw new Error('código 00001701050031121538 retornou null');
  iguais(et5.PESOKG, 5, 'PESOKG (0500)');
  iguais(et5.DATAPRODUCAO, `${ano}-12-31`, 'DATAPRODUCAO (3112)');
  const et075 = interpretarEtiquetaBalanca('00004203007501010000');
  if (!et075) throw new Error('código 00004203007501010000 retornou null');
  iguais(et075.CODPRODUTO, '000042', 'CODPRODUTO');
  iguais(et075.QTDE, 3, 'QTDE');
  iguais(et075.PESOKG, 0.75, 'PESOKG (0075)');
  iguais(et075.DATAPRODUCAO, `${ano}-01-01`, 'DATAPRODUCAO (0101)');
  console.log('✓ Pesos 5 e 0,75 kg, virada de ano não (31/12, 01/01), outro produto/qtde 3');

  // 3. Espaços e quebras ao redor (scanner de teclado manda Enter no fim)
  const etLimpo = interpretarEtiquetaBalanca('  00001701179023091538\r\n');
  if (!etLimpo || etLimpo.CODPRODUTO !== '000017') {
    throw new Error('código com espaços/Enter ao redor não foi aceito');
  }
  console.log('✓ Espaços e Enter ao redor são ignorados (trim)');

  // 4. Códigos inválidos devolvem null
  const invalidos = [
    '0000170117902309153',   // 19 dígitos
    '000017011790230915388', // 21 dígitos
    '0000170117902309153X',  // letra no fim
    'A0001701179023091538',  // letra no começo
    '',                      // vazio
    '00001701179032091538',  // dia 32/09
    '00001701179031021538',  // 31/02
    '00001701179000091538',  // dia 00/09
    '00001701179023001538',  // 23/mês 00
    '000075041874200826100', // 21 dígitos
    '000075041874200826100123', // 23 dígitos
    '0000750418742032261001',  // 22 dígitos, dia 32/08
    '0000750418743109261001',  // 22 dígitos, 31/09 (inválido)
  ];
  for (const codigo of invalidos) {
    if (interpretarEtiquetaBalanca(codigo) !== null) {
      throw new Error(`código inválido foi aceito: "${codigo}"`);
    }
  }
  console.log(`✓ ${invalidos.length} códigos inválidos rejeitados (tamanho, letras, datas tipo 32/09, 31/02, 00/09)`);

  console.log('\nSmoke test da etiqueta da balança: TUDO OK');
} finally {
  rmSync(dirTemp, { recursive: true, force: true });
}
