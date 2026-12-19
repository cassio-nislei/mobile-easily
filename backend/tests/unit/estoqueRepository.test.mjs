import { describe, it, expect } from 'vitest';
import { estoqueRepository } from '../../src/repositories/estoqueRepository.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { tableNames } from '../../src/config/database.js';

// O setup global (tests/setup.mjs) usa SQLite :memory: e limpa as tabelas
// (incluindo c000000) antes de cada teste — cada teste começa sem a linha
// de sequência 'c000032'.

describe('EstoqueRepository.getNextSequencia', () => {
  it('devolve a sequência incrementada como number (transação invocada)', () => {
    sqliteManager.run(`
      INSERT INTO ${tableNames.sequencia} (codigo, tabela, sequencia, unidneg)
      VALUES ('c000032', 'C000032_INS', 5, '000001')
    `);

    const sequencia = estoqueRepository.getNextSequencia();

    // Sem o "()" em sqliteManager.transaction(fn)() o método devolveria a
    // função transacional (typeof 'function') em vez do número
    expect(typeof sequencia).toBe('number');
    expect(sequencia).toBe(6);

    // O UPDATE precisa ter persistido o novo valor na tabela
    const row = sqliteManager.get(
      `SELECT sequencia FROM ${tableNames.sequencia} WHERE codigo = 'c000032'`
    );
    expect(row?.sequencia).toBe(6);
  });

  it('cria a linha c000032 quando ela não existe e devolve 1', () => {
    const sequencia = estoqueRepository.getNextSequencia();

    expect(sequencia).toBe(1);

    // A linha de sequência precisa ter sido criada
    const row = sqliteManager.get(
      `SELECT codigo, tabela, sequencia, unidneg FROM ${tableNames.sequencia} WHERE codigo = 'c000032'`
    );
    expect(row).toMatchObject({
      codigo: 'c000032',
      tabela: 'C000032_INS',
      sequencia: 1,
      unidneg: '000001',
    });
  });

  it('devolve valores sequenciais em chamadas consecutivas (n, n+1)', () => {
    const primeira = estoqueRepository.getNextSequencia(); // cria a linha com 1
    const segunda = estoqueRepository.getNextSequencia();  // incrementa para 2

    expect(primeira).toBe(1);
    expect(segunda).toBe(primeira + 1);
    expect(segunda).toBe(2);
  });
});
