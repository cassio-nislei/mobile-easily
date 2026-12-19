import { sqliteManager } from '../src/database/sqlite.js';
import { runMigrations } from '../src/database/migrate.js';
import { tableNames } from '../src/config/database.js';

/**
 * Setup global para testes
 * Usa banco em memória para isolamento
 */

// Mock do console para não poluir output dos testes
global.console = {
  ...console,
  log: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  info: jest.fn(),
  debug: jest.fn(),
};

beforeAll(async () => {
  // Configura SQLite em memória para testes
  sqliteManager.path = ':memory:';
  sqliteManager.db = null;
  sqliteManager.init();
  await runMigrations();
});

afterAll(() => {
  sqliteManager.close();
});

beforeEach(() => {
  // Limpa tabelas entre testes (exceto migrations)
  const tables = Object.values(tableNames);
  for (const table of tables) {
    try {
      sqliteManager.exec(`DELETE FROM ${table}`);
    } catch {
      // Tabela pode não existir ainda
    }
  }
  // Reset auto-sync service
  jest.clearAllMocks();
});