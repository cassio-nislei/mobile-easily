/**
 * Serviço de banco SQLite embarcado (sql.js compilado para WebAssembly).
 *
 * - O banco vive em memória durante a sessão;
 * - A cada escrita, agenda a persistência dos bytes no IndexedDB (debounce);
 * - Ao iniciar, recarrega os bytes persistidos, se existirem;
 * - Migrations do schema ficam em ./migrations e são aplicadas por versão.
 *
 * Quando as tabelas de negócio forem definidas, os repositórios devem
 * importar daqui: run() para escrita, getAll()/getOne() para leitura.
 */

import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import type { Database } from 'sql.js';
import { apagarBytes, carregarBytes, salvarBytes } from './indexeddb';

// sql.js é um módulo CommonJS. Sob ESM/Vite, `import ... from 'sql.js'`
// perde o export default (o browser build só expõe module.exports).
// Carregamos dinamicamente e pegamos a propriedade default do namespace.
type InitSqlJs = (config?: unknown) => Promise<import('sql.js').SqlJsStatic>;

async function carregarInitSqlJs(): Promise<InitSqlJs> {
  const modulo = await import('sql.js/dist/sql-wasm-browser.js');
  const namespace = modulo as { default?: InitSqlJs };
  return namespace.default ?? (namespace as unknown as InitSqlJs);
}
import { MIGRACOES } from './migrations';

export type ValorSQL = null | number | string | Uint8Array;
/** Parâmetros de bind: array posicional, objeto nomeado ou null */
export type ParametrosSQL = ValorSQL[] | Record<string, ValorSQL> | null;
export type RegistroSQL = Record<string, ValorSQL>;
/** Objeto parcial de upsert — apenas os campos definidos são gravados */
export type RegistroUpsert = Record<string, ValorSQL | undefined>;

const ATRASO_AUTOSAVE_MS = 400;

let instancia: Database | null = null;
let promessaInit: Promise<Database> | null = null;
let timerAutosave: ReturnType<typeof setTimeout> | null = null;
let flushDescarregamentoRegistrado = false;

function obterInstancia(): Database {
  if (!instancia) {
    throw new Error('Banco de dados não inicializado — chame initDatabase() antes');
  }
  return instancia;
}

/**
 * Inicializa (ou recarrega) o banco de dados.
 * Idempotente e seguro para chamadas concorrentes (React StrictMode incluso).
 */
export async function initDatabase(): Promise<Database> {
  if (instancia) return instancia;
  if (promessaInit) return promessaInit;

  promessaInit = (async () => {
    const SQL = await (await carregarInitSqlJs())({ locateFile: () => wasmUrl });

    const bytesExistentes = await carregarBytes().catch((erro) => {
      console.warn('[db] Não foi possível ler o banco persistido, iniciando vazio:', erro);
      return null;
    });

    const db = bytesExistentes ? new SQL.Database(bytesExistentes) : new SQL.Database();
    instancia = db;

    const aplicouMigrations = aplicarMigracoes(db);
    if (aplicouMigrations || !bytesExistentes) {
      agendarPersistencia();
    }
    registrarFlushAoDescarregar();
    return db;
  })();

  try {
    return await promessaInit;
  } catch (erro) {
    // Permite uma nova tentativa após falha (ex: WASM não carregou)
    promessaInit = null;
    instancia = null;
    throw erro;
  }
}

/** Aplica as migrations pendentes. Retorna true se alguma rodou. */
function aplicarMigracoes(db: Database): boolean {
  const resultadoVersao = db.exec('PRAGMA user_version');
  const versaoAtual = Number(resultadoVersao[0]?.values[0]?.[0] ?? 0);
  const pendentes = MIGRACOES.filter((m) => m.versao > versaoAtual);
  if (pendentes.length === 0) return false;

  for (const migracao of pendentes) {
    console.log(`[db] Aplicando migration v${migracao.versao}: ${migracao.nome}`);
    db.run('BEGIN');
    try {
      for (const comando of migracao.comandos) {
        db.run(comando);
      }
      db.run(`PRAGMA user_version = ${migracao.versao}`);
      db.run('COMMIT');
    } catch (erro) {
      db.run('ROLLBACK');
      throw erro;
    }
  }
  return true;
}

/** Executa um comando de escrita (INSERT/UPDATE/DELETE/DDL) e agenda a persistência. */
export function run(sql: string, parametros?: ParametrosSQL): void {
  obterInstancia().run(sql, normalizarParametros(sql, parametros));
  agendarPersistencia();
}

/** Converte parâmetros nomeados (:nome) em array posicional para sql.js. */
function normalizarParametros(sql: string, parametros?: ParametrosSQL): ValorSQL[] {
  if (!parametros || Array.isArray(parametros)) return parametros ?? [];
  const nomes = Array.from(sql.matchAll(/:(\w+)/g), (m) => m[1]);
  return nomes.map((nome) => parametros[nome] ?? null);
}

/** Executa uma consulta e retorna todas as linhas como objetos { coluna: valor }. */
export function getAll<T = RegistroSQL>(sql: string, parametros?: ParametrosSQL): T[] {
  const statement = obterInstancia().prepare(sql);
  try {
    if (parametros !== undefined) {
      statement.bind(normalizarParametros(sql, parametros));
    }
    const linhas: T[] = [];
    while (statement.step()) {
      linhas.push(statement.getAsObject() as T);
    }
    return linhas;
  } finally {
    statement.free();
  }
}

/** Retorna a primeira linha da consulta, ou null se não houver resultado. */
export function getOne<T = RegistroSQL>(sql: string, parametros?: ParametrosSQL): T | null {
  return getAll<T>(sql, parametros)[0] ?? null;
}

/**
 * Executa múltiplas escritas dentro de uma única transação
 * (ou tudo persiste, ou nada). A persistência é agendada ao final.
 */
export function emTransacao(operacao: () => void): void {
  const db = obterInstancia();
  db.run('BEGIN');
  try {
    operacao();
    db.run('COMMIT');
  } catch (erro) {
    db.run('ROLLBACK');
    throw erro;
  }
  agendarPersistencia();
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

/** Agenda a persistência dos bytes no IndexedDB (com debounce). */
function agendarPersistencia(): void {
  if (timerAutosave !== null) {
    clearTimeout(timerAutosave);
  }
  timerAutosave = setTimeout(() => {
    timerAutosave = null;
    void persistirAgora();
  }, ATRASO_AUTOSAVE_MS);
}

/** Persiste imediatamente os bytes do banco no IndexedDB. */
export async function persistirAgora(): Promise<void> {
  if (timerAutosave !== null) {
    clearTimeout(timerAutosave);
    timerAutosave = null;
  }
  if (!instancia) return;
  try {
    await salvarBytes(instancia.export());
  } catch (erro) {
    console.warn('[db] Falha ao persistir banco local (dados seguem apenas em memória):', erro);
  }
}

/**
 * Garante a persistência quando a página é fechada ou escondida: o autosave
 * é debounced, e a última escrita seria perdida se o app fosse fechado
 * dentro da janela de debounce. Registra os listeners uma única vez.
 */
function registrarFlushAoDescarregar(): void {
  if (flushDescarregamentoRegistrado || typeof window === 'undefined') return;
  flushDescarregamentoRegistrado = true;

  // pagehide dispara também no encerramento em navegadores mobile
  window.addEventListener('pagehide', () => {
    void persistirAgora();
  });
  // visibilitychange→hidden cobre o app indo para segundo plano
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void persistirAgora();
    }
  });
}

/** Apaga o banco persistido e recria do zero (reaplica as migrations). */
export async function resetDatabase(): Promise<Database> {
  if (instancia) {
    instancia.close();
    instancia = null;
  }
  promessaInit = null;
  await apagarBytes().catch((erro) => {
    console.warn('[db] Falha ao apagar banco persistido:', erro);
  });
  return initDatabase();
}

/** Fecha a instância em memória (a cópia persistida no IndexedDB permanece). */
export function fecharDatabase(): void {
  if (instancia) {
    instancia.close();
    instancia = null;
  }
  promessaInit = null;
}
