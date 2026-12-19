/**
 * Mock do Firebird para testes
 * Simula comportamento do node-firebird sem conexão real
 */

const mockData = {
  c000056: [],
  c000057: [],
  c000007: [],
  c000025: [],
  c000100: [],
  embarque: [],
  embarquecx: [],
};

let queryCallCount = 0;
let procedureCalls = [];

export const firebirdMock = {
  config: {},
  attached: false,

  attach(config) {
    this.config = config;
    this.attached = true;
    return Promise.resolve(this.createMockDb());
  },

  createMockDb() {
    return {
      query: (sql, params, callback) => {
        queryCallCount++;
        const result = this.executeMockQuery(sql, params);
        setImmediate(() => callback(null, result));
      },
      detach: () => {
        this.attached = false;
      },
      transaction: (isolation, callback) => {
        const mockTransaction = {
          commit: (cb) => setImmediate(() => cb(null)),
          rollback: (cb) => setImmediate(() => cb(null)),
        };
        setImmediate(() => callback(null, mockTransaction));
      },
    };
  },

  // Conexão e stored procedures (ex.: C000032_INS da movimentação de estoque)
  getConnection() {
    return Promise.resolve(this.createMockDb());
  },

  executeProcedure(db, procedureName, params = []) {
    procedureCalls.push({
      procedure: String(procedureName).toUpperCase(),
      params: [...params],
    });
    return Promise.resolve([]);
  },

  executeMockQuery(sql, params = []) {
    const upperSql = sql.toUpperCase().trim();

    // SELECT queries
    if (upperSql.startsWith('SELECT')) {
      // Query de estoque com JOIN (c000100 INNER JOIN c000025)
      if (upperSql.includes('FROM C000100') || upperSql.includes('FROM c000100')) {
        if (upperSql.includes('INNER JOIN') || upperSql.includes('JOIN')) {
          // Filtra por USA_BALANCA = '1'
          const estoques = mockData['c000100'];
          const produtos = new Map(mockData['c000025'].map(p => [p.CODIGO ?? p.codproduto, p]));
          
          return estoques
            .filter(e => {
              const codProduto = e.CODPRODUTO ?? e.codproduto;
              const produto = produtos.get(codProduto);
              return produto && (produto.USA_BALANCA === '1' || produto.usa_balanca === '1');
            })
            .map(e => {
              const codProduto = e.CODPRODUTO ?? e.codproduto;
              const produto = produtos.get(codProduto);
              return {
                ...e,
                USA_BALANCA: produto?.USA_BALANCA ?? produto?.usa_balanca ?? '1'
              };
            });
        }
        return this.filterData('c000100', sql, params);
      }
      if (upperSql.includes('FROM C000056') || upperSql.includes('FROM c000056')) {
        return this.filterData('c000056', sql, params);
      }
      if (upperSql.includes('FROM C000057') || upperSql.includes('FROM c000057')) {
        return this.filterData('c000057', sql, params);
      }
      if (upperSql.includes('FROM C000007') || upperSql.includes('FROM c000007')) {
        return this.filterData('c000007', sql, params);
      }
      if (upperSql.includes('FROM C000025') || upperSql.includes('FROM c000025')) {
        return this.filterData('c000025', sql, params);
      }
      if (upperSql.includes('FROM EMBARQUE') || upperSql.includes('FROM embarque')) {
        return this.filterData('embarque', sql, params);
      }
      if (upperSql.includes('FROM EMBARQUECX') || upperSql.includes('FROM embarquecx')) {
        return this.filterData('embarquecx', sql, params);
      }
      if (upperSql.includes('RDB$DATABASE')) {
        return [{ 1: 1 }];
      }
    }

    // INSERT queries (retorna vazio, só simula sucesso)
    if (upperSql.startsWith('INSERT')) {
      return [];
    }

    return [];
  },

  /**
   * Aplica um filtro `coluna IN (...)` ou `coluna NOT IN (...)`.
   * Antes, o teste de `NOT IN` caía no ramo do `IN` e invertia o resultado
   * (o delta de download usa NOT IN NUMPEDIDO).
   */
  aplicarFiltroIn(data, whereClause, params, coluna, campo) {
    if (!whereClause.includes(coluna) || !whereClause.includes('IN')) return data;
    const negado = whereClause.includes('NOT IN');
    return data.filter((row) =>
      negado ? !params.includes(row[campo]) : params.includes(row[campo]),
    );
  },

  filterData(table, sql, params) {
    let data = [...mockData[table]];

    // Filtros simples baseados em parâmetros
    if (params.length > 0) {
      const whereClause = sql.toUpperCase().split('WHERE')[1] || '';

      data = this.aplicarFiltroIn(data, whereClause, params, 'CODCLIENTE', 'codcliente');
      data = this.aplicarFiltroIn(data, whereClause, params, 'NUMPEDIDO', 'numpedido');
      data = this.aplicarFiltroIn(data, whereClause, params, 'CODPRODUTO', 'codproduto');
      data = this.aplicarFiltroIn(data, whereClause, params, 'NUMBARQUE', 'numembarque');

      if (whereClause.includes('STATUS') && whereClause.includes("= 'N'")) {
        data = data.filter(row => row.status === 'N');
      }
      if (whereClause.includes('DT_SINC_ENV') && whereClause.includes('IS NOT NULL')) {
        data = data.filter(row => row.DT_SINC_ENV !== null && row.DT_SINC_ENV !== undefined);
      }
    }

    return data;
  },

  // Helpers para testes
  setData(table, data) {
    mockData[table] = data;
  },

  getData(table) {
    return [...mockData[table]];
  },

  clearAll() {
    Object.keys(mockData).forEach(key => { mockData[key] = []; });
    queryCallCount = 0;
    procedureCalls = [];
  },

  getQueryCount() {
    return queryCallCount;
  },

  /** Chamadas de stored procedure registradas (filtradas por nome, se informado). */
  getProcedureCalls(procedureName) {
    if (!procedureName) return [...procedureCalls];
    const alvo = String(procedureName).toUpperCase();
    return procedureCalls.filter((chamada) => chamada.procedure === alvo);
  },
};

export default firebirdMock;