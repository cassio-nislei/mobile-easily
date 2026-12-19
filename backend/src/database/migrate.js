import { readFileSync, readdirSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { sqliteManager } from './sqlite.js';
import { env } from '../config/env.js';
import pino from 'pino';

const logger = pino({ level: env.log.level });

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Executa todas as migrations pendentes
 */
export async function runMigrations() {
  const migrationsDir = resolve(__dirname, 'migrations');

  // Garante que a tabela de controle de migrations existe
  sqliteManager.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT UNIQUE NOT NULL,
      executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Lista arquivos de migration (.sql ou .js para migrations funcionais)
  const files = readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql') || f.endsWith('.js'))
    .sort();

  logger.info({ count: files.length }, 'Migrations encontradas');

  for (const file of files) {
    // Verifica se já foi executada
    const executed = sqliteManager.get(
      'SELECT 1 FROM schema_migrations WHERE filename = ?',
      [file]
    );

    if (executed) {
      logger.debug({ file }, 'Migration já executada, pulando');
      continue;
    }

    logger.info({ file }, 'Executando migration');

    try {
      const sql = readFileSync(resolve(migrationsDir, file), 'utf-8');

      // Executa em transação.
      // Migrations que começam com "// @fn" exportam uma função default
      // (db) que executa a lógica condicional. Isso é necessário porque o
      // SQLite não suporta "ADD COLUMN IF NOT EXISTS" — a migration 004
      // adiciona colunas que a 003 deixou de fora em bancos já existentes.
      const isFunction = sql.startsWith('// @fn');
      const migration = isFunction
        ? (await import(`file://${resolve(migrationsDir, file)}`)).default
        : null;

      sqliteManager.transaction(() => {
        if (isFunction) {
          migration(sqliteManager);
        } else {
          sqliteManager.exec(sql);
        }
        sqliteManager.run(
          'INSERT INTO schema_migrations (filename) VALUES (?)',
          [file]
        );
      })();

      logger.info({ file }, 'Migration executada com sucesso');
    } catch (error) {
      logger.error({ err: error, file }, 'Erro ao executar migration');
      throw error;
    }
  }

  logger.info('Todas as migrations executadas');
}

/**
 * Verifica status das migrations
 */
export function getMigrationStatus() {
  const migrationsDir = resolve(__dirname, 'migrations');
  const files = readdirSync(migrationsDir)
    .filter(f => f.endsWith('.sql'))
    .sort();

  const executed = sqliteManager.all('SELECT filename FROM schema_migrations');
  const executedSet = new Set(executed.map(e => e.filename));

  return files.map(file => ({
    file,
    executed: executedSet.has(file),
  }));
}

// Executa se chamado diretamente
if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations()
    .then(() => {
      logger.info('Migrações concluídas');
      process.exit(0);
    })
    .catch(err => {
      logger.error({ err }, 'Falha nas migrações');
      process.exit(1);
    });
}

export default { runMigrations, getMigrationStatus };