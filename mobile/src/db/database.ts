/**
 * Serviço de banco SQLite embarcado (expo-sqlite, API síncrona).
 *
 * Porta do protótipo web (sql.js + IndexedDB) para React Native:
 * - Mantém exatamente os MESMOS exports/assinaturas do web (initDatabase/run/
 *   getAll/getOne/emTransacao/salvarUpsert/persistirAgora/resetDatabase/
 *   fecharDatabase + tipos), permitindo que os repositórios e a camada de API
 *   portem sem nenhuma edição.
 * - O SQLite nativo persiste em disco por conta própria — a camada de autosave
 *   do IndexedDB do web não tem equivalente aqui (persistirAgora é no-op).
 * - Migrations do schema ficam em ./migrations e são aplicadas por versão
 *   (PRAGMA user_version), como no web.
 *
 * Quando as tabelas de negócio forem definidas, os repositórios devem
 * importar daqui: run() para escrita, getAll()/getOne() para leitura.
 */

import * as SQLite from 'expo-sqlite';
import { MIGRACOES } from './migrations';

export type ValorSQL = null | number | string | Uint8Array;
/** Parâmetros de bind: array posicional, objeto nomeado ou null */
export type ParametrosSQL = ValorSQL[] | Record<string, ValorSQL> | null;
export type RegistroSQL = Record<string, ValorSQL>;
/** Objeto parcial de upsert — apenas os campos definidos são gravados */
export type RegistroUpsert = Record<string, ValorSQL | undefined>;

const NOME_BANCO = 'easily.db';

let instancia: SQLite.SQLiteDatabase | null = null;
let promessaInit: Promise<SQLite.SQLiteDatabase> | null = null;

function obterInstancia(): SQLite.SQLiteDatabase {
  if (!instancia) {
    throw new Error('Banco de dados não inicializado — chame initDatabase() antes');
  }
  return instancia;
}

/**
 * Inicializa (ou recarrega) o banco de dados.
 * Idempotente e seguro para chamadas concorrentes (React StrictMode incluso).
 */
export async function initDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (instancia) return instancia;
  if (promessaInit) return promessaInit;

  promessaInit = (async () => {
    const db = SQLite.openDatabaseSync(NOME_BANCO);
    instancia = db;

    aplicarMigracoes(db);
    // Nada a persistir manualmente — o SQLite grava em disco nativamente.
    return db;
  })();

  try {
    return await promessaInit;
  } catch (erro) {
    // Permite uma nova tentativa após falha
    promessaInit = null;
    instancia = null;
    throw erro;
  }
}

/** Aplica as migrations pendentes. */
function aplicarMigracoes(db: SQLite.SQLiteDatabase): void {
  // PRAGMA user_version devolve uma linha de uma coluna — pega o valor
  // independente do nome da coluna.
  const linhaVersao = db.getFirstSync('PRAGMA user_version');
  const versaoAtual = Number(linhaVersao ? Object.values(linhaVersao)[0] : 0);
  const pendentes = MIGRACOES.filter((m) => m.versao > versaoAtual);
  if (pendentes.length === 0) return;

  for (const migracao of pendentes) {
    console.log(`[db] Aplicando migration v${migracao.versao}: ${migracao.nome}`);
    db.execSync('BEGIN');
    try {
      for (const comando of migracao.comandos) {
        // execSync = sqlite3_exec: aceita string multi-statement (os .sql
        // inteiros, DDL + seeds), ao contrário do runSync (statement único).
        db.execSync(comando);
      }
      db.execSync(`PRAGMA user_version = ${migracao.versao}`);
      db.execSync('COMMIT');
    } catch (erro) {
      db.execSync('ROLLBACK');
      throw erro;
    }
  }
}

/** Executa um comando de escrita (INSERT/UPDATE/DELETE/DDL). */
export function run(sql: string, parametros?: ParametrosSQL): void {
  obterInstancia().runSync(sql, normalizarParametros(sql, parametros) as ValorSQL[]);
}

/** Converte parâmetros nomeados (:nome) em array posicional (idêntico ao web). */
function normalizarParametros(sql: string, parametros?: ParametrosSQL): ValorSQL[] {
  if (!parametros || Array.isArray(parametros)) return parametros ?? [];
  const nomes = Array.from(sql.matchAll(/:(\w+)/g), (m) => m[1]);
  return nomes.map((nome) => parametros[nome] ?? null);
}

/** Executa uma consulta e retorna todas as linhas como objetos { coluna: valor }. */
export function getAll<T = RegistroSQL>(sql: string, parametros?: ParametrosSQL): T[] {
  return obterInstancia().getAllSync<T>(sql, normalizarParametros(sql, parametros) as ValorSQL[]);
}

/** Retorna a primeira linha da consulta, ou null se não houver resultado. */
export function getOne<T = RegistroSQL>(sql: string, parametros?: ParametrosSQL): T | null {
  return obterInstancia().getFirstSync<T>(sql, normalizarParametros(sql, parametros) as ValorSQL[]) ?? null;
}

/**
 * Executa múltiplas escritas dentro de uma única transação
 * (ou tudo persiste, ou nada).
 *
 * A profundidade permite que fachadas de domínio compostas (por exemplo,
 * pesagem + outbox) reutilizem repositórios que já usam emTransacao sem
 * abrir uma transação SQLite aninhada, que o SQLite não aceita.
 */
let profundidadeTransacao = 0;

export function emTransacao(operacao: () => void): void {
  const db = obterInstancia();
  const transacaoRaiz = profundidadeTransacao === 0;
  if (transacaoRaiz) db.execSync('BEGIN');
  profundidadeTransacao++;

  try {
    operacao();
    profundidadeTransacao--;
    if (transacaoRaiz) db.execSync('COMMIT');
  } catch (erro) {
    profundidadeTransacao = 0;
    if (transacaoRaiz) db.execSync('ROLLBACK');
    throw erro;
  }
}

/**
 * Upsert genérico (INSERT ... ON CONFLICT(chaves) DO UPDATE) para tabelas
 * espelho do ERP. Aceita objeto parcial: apenas os campos definidos (além
 * das chaves) são gravados — os demais permanecem como estão (numa
 * atualização) ou assumem DEFAULT/NULL (numa inserção). Se só as chaves
 * forem informadas, insere ignorando duplicado.
 */
export function salvarUpsert(tabela: string, chaves: string[], registro: RegistroUpsert): void {
  const campos = Object.keys(registro).filter(
    (campo) => !chaves.includes(campo) && registro[campo] !== undefined,
  );

  if (campos.length === 0) {
    run(
      `INSERT OR IGNORE INTO ${tabela} (${chaves.join(', ')}) VALUES (${chaves.map(() => '?').join(', ')})`,
      chaves.map((chave) => registro[chave] ?? null),
    );
    return;
  }

  const colunas = [...chaves, ...campos];
  const atualizacoes = campos.map((campo) => `${campo} = excluded.${campo}`).join(', ');

  run(
    `INSERT INTO ${tabela} (${colunas.join(', ')})
     VALUES (${colunas.map(() => '?').join(', ')})
     ON CONFLICT(${chaves.join(', ')}) DO UPDATE SET ${atualizacoes}`,
    colunas.map((coluna) => registro[coluna] ?? null),
  );
}

/** No-op no RN — o SQLite persiste nativamente em disco (paridade com o web). */
export async function persistirAgora(): Promise<void> {}

/** Apaga o banco em disco e recria do zero (reaplica as migrations). */
export async function resetDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (instancia) {
    instancia.closeSync();
    instancia = null;
  }
  promessaInit = null;
  await SQLite.deleteDatabaseAsync(NOME_BANCO);
  return initDatabase();
}

/** Fecha a instância (o arquivo do banco em disco permanece). */
export function fecharDatabase(): void {
  if (instancia) {
    instancia.closeSync();
    instancia = null;
  }
  promessaInit = null;
}
