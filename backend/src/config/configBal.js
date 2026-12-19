import { existsSync, readFileSync } from 'node:fs';

const CONFIG_PATH = 'C:\\FRIGO\\configBal.ini';

export function estoqueDeveMovimentar() {
  if (!existsSync(CONFIG_PATH)) return false;

  const conteudo = readFileSync(CONFIG_PATH, 'utf8');
  let secao = '';
  for (const linhaBruta of conteudo.split(/\r?\n/)) {
    const linha = linhaBruta.trim();
    if (!linha || linha.startsWith(';') || linha.startsWith('#')) continue;
    if (linha.startsWith('[') && linha.endsWith(']')) {
      secao = linha.slice(1, -1).trim().toLowerCase();
      continue;
    }
    if (secao !== 'movimento') continue;
    const separador = linha.indexOf('=');
    if (separador < 0) continue;
    const chave = linha.slice(0, separador).trim().toLowerCase();
    const valor = linha.slice(separador + 1).trim();
    if (chave === 'estoquemove') return valor === '1';
  }

  return false;
}

export { CONFIG_PATH };
