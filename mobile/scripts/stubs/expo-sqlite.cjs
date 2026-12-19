/**
 * Stub do expo-sqlite para validação de runtime em Node (scripts/validar-db-runtime.mts).
 *
 * Reproduz a superfície síncrona documentada do expo-sqlite (SDK 57 —
 * docs.expo.dev/versions/v57.0.0/sdk/sqlite) sobre o SQLite real do Node
 * (node:sqlite, DatabaseSync). Só a fronteira nativa é substituída: todo o
 * resto (database.ts, migrations, repositórios, camada de API) roda o
 * código real do app.
 *
 * Diferenças conscientes em relação ao nativo:
 * - O arquivo do banco vive em EASILY_SQLITE_DIR (ou %TMP%/easily-sqlite-validacao),
 *   não no diretório de documentos do app — e a env é relida a cada acesso,
 *   para o teste de gate alternar cenários no mesmo processo.
 * - runSync/getAllSync/getFirstSync aceitam array posicional, objeto nomeado
 *   (:nome, como o expo) ou nada. O expo-sqlite (como o sql.js do web) faz
 *   bind por ÍNDICE: os valores do array caem nos slots de parâmetro na
 *   ordem, sejam `?` ou `:nome`. O node:sqlite só aceita array em slots `?`
 *   (nomeado exige objeto) — então `:nome` fora de literais e comentários é
 *   reescrito como `?` antes do prepare, preservando a ordem dos slots.
 *   Objetos nomeados são resolvidos na ordem de aparição dos `:nome` (mesmo
 *   contrato do normalizarParametros do database.ts).
 * - Erros de bind/falhas são os do SQLite real (mesma semântica de falha).
 */

'use strict';

const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

/**
 * Lido a CADA acesso (não no load): permite ao teste de gate apontar o
 * banco para um diretório inválido (cenário de erro) e voltar para um
 * válido (recuperação via "Tentar Novamente") no mesmo processo.
 */
function diretorio() {
  return process.env.EASILY_SQLITE_DIR || path.join(os.tmpdir(), 'easily-sqlite-validacao');
}

/** Conexões abertas por nome de banco (para fechar antes de excluir). */
const abertas = new Map();

function caminhoDoBanco(nome) {
  return path.join(diretorio(), path.basename(nome));
}

/**
 * Reescreve os placeholders nomeados (:nome) como `?`, preservando a ordem.
 * Scaneia o SQL respeitando literais '...' (com escape '' por duplicação) e
 * comentários -- e /* *\/ — dois-pontos dentro deles são texto, não bind.
 */
function reescreverNomeados(sql) {
  let resultado = '';
  let dentroLiteral = false;
  let comentario = 0; // 1 = -- (até \n) | 2 = /* *\/ (até *\/)

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];

    if (comentario === 1) {
      resultado += ch;
      if (ch === '\n') comentario = 0;
      continue;
    }
    if (comentario === 2) {
      if (ch === '*' && sql[i + 1] === '/') {
        resultado += '*/';
        i++;
        comentario = 0;
      } else {
        resultado += ch;
      }
      continue;
    }
    if (dentroLiteral) {
      resultado += ch;
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          resultado += "'";
          i++; // '' = aspas escapadas, continua no literal
        } else {
          dentroLiteral = false;
        }
      }
      continue;
    }

    if (ch === "'") {
      dentroLiteral = true;
      resultado += ch;
    } else if (ch === '-' && sql[i + 1] === '-') {
      comentario = 1;
      resultado += '--';
      i++;
    } else if (ch === '/' && sql[i + 1] === '*') {
      comentario = 2;
      resultado += '/*';
      i++;
    } else if (ch === ':' && /[A-Za-z_]/.test(sql[i + 1] ?? '')) {
      // :nome → ? (o nome nunca começa com dígito — '14:30' continua literal)
      let j = i + 1;
      while (j < sql.length && /\w/.test(sql[j])) j++;
      resultado += '?';
      i = j - 1;
    } else {
      resultado += ch;
    }
  }
  return resultado;
}

/**
 * Ajusta o par (sql, params) para a forma aceita pelo node:sqlite:
 * - array: bind por índice como no expo (com os :nome reescritos em ordem);
 * - objeto: valores na ordem de aparição dos :nome do SQL original;
 * - nada: sem binds.
 */
function ajustarBinds(source, params) {
  if (params === undefined || params === null) {
    return { sql: source, binds: [] };
  }
  if (Array.isArray(params)) {
    return { sql: reescreverNomeados(source), binds: params };
  }
  // Objeto nomeado — mesma extração do normalizarParametros do database.ts.
  const nomes = Array.from(source.matchAll(/:(\w+)/g), (m) => m[1]);
  return {
    sql: reescreverNomeados(source),
    binds: nomes.map((nome) => params[nome] ?? params[`:${nome}`] ?? null),
  };
}

class SQLiteDatabase {
  constructor(nome) {
    fs.mkdirSync(diretorio(), { recursive: true });
    this._nome = nome;
    this._db = new DatabaseSync(caminhoDoBanco(nome));
    abertas.set(nome, this);
  }

  /** Executa uma string com um ou mais statements (sqlite3_exec). */
  execSync(source) {
    this._db.exec(source);
  }

  /** Escrita única (INSERT/UPDATE/DELETE/DDL). */
  runSync(source, params) {
    const { sql, binds } = ajustarBinds(source, params);
    this._db.prepare(sql).run(...binds);
  }

  /** Todas as linhas de um SELECT como objetos { coluna: valor }. */
  getAllSync(source, params) {
    const { sql, binds } = ajustarBinds(source, params);
    return this._db.prepare(sql).all(...binds);
  }

  /** Primeira linha de um SELECT, ou null. */
  getFirstSync(source, params) {
    const { sql, binds } = ajustarBinds(source, params);
    return this._db.prepare(sql).get(...binds) ?? null;
  }

  closeSync() {
    this._db.close();
    abertas.delete(this._nome);
  }
}

/** Abre (ou cria) o banco pelo nome — mesmo contrato do expo-sqlite. */
function openDatabaseSync(nome) {
  return new SQLiteDatabase(nome);
}

/** Exclui o arquivo do banco em disco (fecha conexões restantes antes). */
async function deleteDatabaseAsync(nome) {
  const aberta = abertas.get(nome);
  if (aberta) aberta.closeSync();
  fs.rmSync(caminhoDoBanco(nome), { force: true });
}

// Export direto (nome simples): o cjs-module-lexer do Node não detecta
// shorthand `async` como export nomeado no `import * as` do app.
module.exports = { openDatabaseSync, deleteDatabaseAsync };
