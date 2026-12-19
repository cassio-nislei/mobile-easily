import { sqliteManager } from '../database/sqlite.js';
import { firebirdPool } from '../database/firebird.js';
import { tableNames } from '../config/database.js';
import pino from 'pino';
import { env } from '../config/env.js';

const logger = pino({ level: env.log.level });

/**
 * Repository para operações com Clientes (c000007)
 */
export class ClienteRepository {
  constructor() {
    this.table = tableNames.cliente;
  }

  // ===========================================
  // OPERAÇÕES SQLITE LOCAL
  // ===========================================

  /**
   * Insere/atualiza clientes em lote no SQLite
   */
  insertClientesBatch(clientes) {
    if (!clientes.length) return { changes: 0 };

    const stmt = sqliteManager.prepare(`
      INSERT OR REPLACE INTO ${this.table} (
        codcliente, razao_social, nome_fantasia, cnpj_cpf,
        endereco, cidade, uf, telefone, email, ativo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    return sqliteManager.transaction(() => {
      let alteracoes = 0;
      for (const c of clientes) {
        alteracoes += stmt.run([
          c.codcliente,
          c.razao_social,
          c.nome_fantasia,
          c.cnpj_cpf,
          c.endereco,
          c.cidade,
          c.uf,
          c.telefone,
          c.email,
          c.ativo || 'S',
        ]).changes;
      }
      return { changes: alteracoes };
    })();
  }

  // ===========================================
  // OPERAÇÕES FIREBIRD (SERVER)
  // ===========================================

  /**
   * Busca clientes pelos códigos especificados
   */
  async getClientesByCodigos(codClientes) {
    if (!codClientes.length) return [];

    const placeholders = codClientes.map(() => '?').join(',');
    const sql = `SELECT * FROM ${this.table} WHERE CODIGO IN (${placeholders})`;
    const clientes = await firebirdPool.query(
      sql,
      codClientes.map((codigo) => String(codigo).padStart(6, '0')),
    );
    return clientes.map((cliente) => ({
      codcliente: Number(cliente.CODIGO?.toString() ?? cliente.codcliente),
      razao_social: cliente.NOME?.toString() ?? cliente.razao_social ?? null,
      nome_fantasia: cliente.APELIDO?.toString() ?? cliente.nome_fantasia ?? null,
      cnpj_cpf: cliente.CPF?.toString() ?? cliente.cnpj_cpf ?? null,
      endereco: cliente.ENDERECO?.toString() ?? cliente.endereco ?? null,
      cidade: cliente.CIDADE?.toString() ?? cliente.cidade ?? null,
      uf: cliente.UF?.toString() ?? cliente.uf ?? null,
      telefone: cliente.TELEFONE1?.toString() ?? cliente.telefone ?? null,
      email: cliente.EMAIL?.toString() ?? cliente.email ?? null,
      ativo: cliente.SITUACAO?.toString() ?? cliente.ativo ?? 'S',
    }));
  }

  /**
   * Busca todos os clientes ativos
   */
  async getAllActiveClientes() {
    const sql = `SELECT * FROM ${this.table} WHERE ativo = 'S'`;
    return firebirdPool.query(sql);
  }
}

export const clienteRepository = new ClienteRepository();
export default clienteRepository;