import { clienteRepository } from '../../src/repositories/clienteRepository.js';
import { sqliteManager } from '../../src/database/sqlite.js';
import { firebirdPool } from '../../src/database/firebird.js';
import { tableNames } from '../../src/config/database.js';

describe('ClienteRepository', () => {
  beforeEach(() => {
    // Limpa tabelas relevantes
    sqliteManager.exec(`DELETE FROM ${tableNames.cliente}`);
  });

  describe('Local SQLite operations', () => {
    test('insertClientesBatch should insert or replace clientes in lote', () => {
      const clientes = [
        {
          codcliente: 1,
          razao_social: 'Cliente 1',
          nome_fantasia: 'Fantasia 1',
          cnpj_cpf: '12345678000100',
          endereco: 'Rua A, 123',
          cidade: 'Cidade A',
          uf: 'SP',
          telefone: '11999999999',
          email: 'cliente1@exemplo.com',
          ativo: 'S',
        },
        {
          codcliente: 2,
          razao_social: 'Cliente 2',
          nome_fantasia: 'Fantasia 2',
          cnpj_cpf: '98765432000100',
          endereco: 'Rua B, 456',
          cidade: 'Cidade B',
          uf: 'RJ',
          telefone: '21999999999',
          email: 'cliente2@exemplo.com',
          ativo: 'S',
        },
      ];

      const result = clienteRepository.insertClientesBatch(clientes);
      expect(result.changes).toBe(2);

      // Verify inserted
      let rows = sqliteManager.all(`SELECT * FROM ${tableNames.cliente} ORDER BY codcliente`);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatchObject({
        codcliente: 1,
        razao_social: 'Cliente 1',
        nome_fantasia: 'Fantasia 1',
        cnpj_cpf: '12345678000100',
        ativo: 'S',
      });
      expect(rows[1]).toMatchObject({
        codcliente: 2,
        razao_social: 'Cliente 2',
        nome_fantasia: 'Fantasia 2',
        cnpj_cpf: '98765432000100',
        ativo: 'S',
      });

      // Now update one and insert a new one
      const clientes2 = [
        {
          codcliente: 1,
          razao_social: 'Cliente 1 Atualizado',
          nome_fantasia: 'Fantasia 1',
          cnpj_cpf: '12345678000100',
          endereco: 'Rua A, 123',
          cidade: 'Cidade A',
          uf: 'SP',
          telefone: '11999999999',
          email: 'cliente1@exemplo.com',
          ativo: 'N', // changed
        },
        {
          codcliente: 3,
          razao_social: 'Cliente 3',
          nome_fantasia: 'Fantasia 3',
          cnpj_cpf: '11111111000100',
          endereco: 'Rua C, 789',
          cidade: 'Cidade C',
          uf: 'MG',
          telefone: '31999999999',
          email: 'cliente3@exemplo.com',
          ativo: 'S',
        },
      ];

      const result2 = clienteRepository.insertClientesBatch(clientes2);
      expect(result2.changes).toBe(2); // one update, one insert

      rows = sqliteManager.all(`SELECT * FROM ${tableNames.cliente} ORDER BY codcliente`);
      expect(rows).toHaveLength(3);
      expect(rows[0]).toMatchObject({
        codcliente: 1,
        razao_social: 'Cliente 1 Atualizado',
        ativo: 'N',
      });
      expect(rows[1]).toMatchObject({
        codcliente: 2,
        razao_social: 'Cliente 2',
        ativo: 'S',
      });
      expect(rows[2]).toMatchObject({
        codcliente: 3,
        razao_social: 'Cliente 3',
        ativo: 'S',
      });
    });
  });

  describe('Firebird operations (mocked)', () => {
    beforeEach(() => {
      // Mock firebirdPool
      vi.spyOn(firebirdPool, 'query').mockImplementation((sql, params) => {
        if (sql.includes('WHERE CODIGO IN')) {
          return [
            { codcliente: 1, razao_social: 'Cliente 1', nome_fantasia: 'Fantasia 1', cnpj_cpf: '12345678000100', ativo: 'S' },
            { codcliente: 2, razao_social: 'Cliente 2', nome_fantasia: 'Fantasia 2', cnpj_cpf: '98765432000100', ativo: 'S' },
          ];
        }
        if (sql.includes('WHERE ativo = ')) {
          return [
            { codcliente: 1, razao_social: 'Cliente 1', nome_fantasia: 'Fantasia 1', cnpj_cpf: '12345678000100', ativo: 'S' },
            { codcliente: 2, razao_social: 'Cliente 2', nome_fantasia: 'Fantasia 2', cnpj_cpf: '98765432000100', ativo: 'S' },
          ];
        }
        return [];
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    test('getClientesByCodigos should return clientes for the given codcliente', async () => {
      const clientes = await clienteRepository.getClientesByCodigos([1, 2]);
      expect(clientes).toHaveLength(2);
      expect(clientes[0].codcliente).toBe(1);
      expect(clientes[1].codcliente).toBe(2);
    });

    test('getAllActiveClientes should return only active clientes', async () => {
      const clientes = await clienteRepository.getAllActiveClientes();
      expect(clientes).toHaveLength(2);
      expect(clientes.every(c => c.ativo === 'S')).toBe(true);
    });
  });
});