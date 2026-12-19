import { describe, it, expect, vi } from 'vitest';
import {
  MobileFirebirdRepository,
  MobileFirebirdError,
} from '../../src/repositories/mobileFirebirdRepository.js';
import {
  convertMobileSnapshot,
  areEquivalentSnapshots,
} from '../../src/services/mobileSyncConverter.js';

function payload(overrides = {}) {
  return {
    CODPEDIDO: '000029',
    PLACA: 'AAA1234',
    DATAEMISSAO: '2026-09-30',
    CODIGOPRODUTO: '000001',
    CODIGOCLIENTE: '000001',
    QTDEPC: 1,
    QTDECX: 1,
    QTDEKG: 12.5,
    TIPOLANCAMENTO: 'M',
    GTINFRIGO: '1234567890123456789012',
    CONSILIA: 'N',
    ALPHA: '1',
    USUARIO: 'Usu',
    STATUS: 'N',
    HORA: '10:20:30',
    CODEMPRESA: 1,
    SETOR: 3,
    TIPO: 'N',
    COD_PRODUTO: 1,
    VALOR: 0.01,
    FLAG: 0,
    ...overrides,
  };
}

function fakePool({ existing = [], commitError = null, reconcileRows = existing } = {}) {
  let selectCount = 0;
  const inserted = [];
  const updates = [];
  const transaction = {};
  return {
    inserted,
    updates,
    getConnection: vi.fn(async () => ({ detach: vi.fn() })),
    beginTransaction: vi.fn(async () => transaction),
    queryInTransaction: vi.fn(async (tx, sql, params) => {
      if (sql.startsWith('SELECT')) {
        selectCount++;
        return selectCount === 1 ? existing : (inserted.length ? inserted : existing);
      }
      if (sql.startsWith('UPDATE')) {
        updates.push({ sql, params });
        return [];
      }
      inserted.push({ ...payload(), CODIGO: 7001 });
      return [];
    }),
    commit: vi.fn(async () => {
      if (commitError) throw commitError;
    }),
    rollback: vi.fn(async () => {}),
    query: vi.fn(async () => reconcileRows),
  };
}

describe('mobileSyncConverter', () => {
  it('converte tipos, datas e omite CODIGO local', () => {
    const converted = convertMobileSnapshot('embarque', payload({ CODIGO: 99, QTDEPC: '2' }));

    expect(converted.table).toBe('EMBARQUE');
    expect(converted.columns).not.toContain('CODIGO');
    expect(converted.columns).not.toContain('UNIDNEG');
    expect(converted.values.QTDEPC).toBe(2);
    expect(converted.values.DATAEMISSAO).toBe('2026-09-30');
    expect(converted.naturalKey.value).toBe('1234567890123456789012');
  });

  it('rejeita snapshot sem chave natural', () => {
    expect(() => convertMobileSnapshot('embarque', payload({ GTINFRIGO: null })))
      .toThrow('GTINFRIGO é obrigatório');
  });

  it('normaliza linha Firebird para comparar o payload sem CODIGO', () => {
    const converted = convertMobileSnapshot('embarque', payload());
    expect(areEquivalentSnapshots('embarque', { ...converted.values, CODIGO: 10 }, converted)).toBe(true);
  });

  it('converte embarque com a grafia real do ERP e suporta miudos', () => {
    const embarque = convertMobileSnapshot('embarque', payload({
      DATAVENCIMETO: '2026-09-30',
    }));
    // O Firebird (EMBARQUE/EMBARQUECX) tem a coluna "DATAVENCIMETO" (typo do
    // ERP), não "DATAVENCIMENTO". O INSERT precisa usar a grafia do ERP.
    expect(embarque.values.DATAVENCIMETO).toBe('2026-09-30');
    expect(embarque.columns).toContain('DATAVENCIMETO');
    expect(embarque.columns).not.toContain('DATAVENCIMENTO');

    const miudos = convertMobileSnapshot('miudos', {
      CODIGO: 10,
      DATAEMISSAO: '2026-09-30',
      QTDEPC: 1,
      QTDEKG: 12.5,
      HORA: '10:20:30',
      GTINFRIGO: 'MIUDOS-123',
      COD_PRODUTO: 1,
      CODCONTRATO: null,
    });
    expect(miudos.table).toBe('MIUDOS');
    expect(miudos.values.CODIGO).toBe(10);
    expect(miudos.columns).not.toContain('CODIGO');
    expect(miudos.values.CODCONTRATO).toBeNull();
  });

  it('aceita as duas grafias da data de vencimento no payload', () => {
    const comTypoDoErp = convertMobileSnapshot('embarque', payload({
      DATAVENCIMETO: '2026-09-30',
      DATAVENCIMENTO: undefined,
    }));
    const comGrafiaCorrigida = convertMobileSnapshot('embarque', payload({
      DATAVENCIMETO: undefined,
      DATAVENCIMENTO: '2026-09-30',
    }));
    expect(comTypoDoErp.columns).toEqual(comGrafiaCorrigida.columns);
    expect(comTypoDoErp.values.DATAVENCIMETO).toBe('2026-09-30');
    expect(comGrafiaCorrigida.values.DATAVENCIMETO).toBe('2026-09-30');
  });

  it('emite apenas colunas que existem no schema real do Firebird', () => {
    // Schema verificado no ERP (BASE.FDB) em 2026-11-01.
    const COLUNAS_ERP_EMBARQUE = [
      'CODIGO', 'CODPEDIDO', 'ROMANEIO', 'PLACA', 'DATAEMISSAO', 'DATAVENCIMETO',
      'CODIGOPRODUTO', 'CODIGOCLIENTE', 'QTDEPC', 'QTDECX', 'QTDEKG',
      'TIPOLANCAMENTO', 'GTINFRIGO', 'CONSILIA', 'ALPHA', 'USUARIO', 'STATUS',
      'HORA', 'CODEMPRESA', 'SETOR', 'TIPO', 'COD_PRODUTO', 'VALOR', 'RASTREIA',
      'FLAG', 'MARCA', 'UNIDNEG', 'DT_SINC_REC',
    ];
    const COLUNAS_ERP_DESOSSA = [
      'CODIGO', 'DATAATUAL', 'DATAEMISSAO', 'CODIGOPRODUTO', 'TURNO', 'QTDEPC',
      'QTDEKG', 'QTDECX', 'LANCAMENTO', 'HORA', 'GTINFRIGO', 'USUARIO', 'STATUS',
      'TIPO', 'COD_PRODUTO', 'MARCA', 'LOTE', 'ESTOQUE', 'DATAALTEROU',
      'HORAALTEROU', 'QTDEKG_ANT', 'CONCILIADO', 'UNITARIO', 'VALOR', 'UNIDNEG',
    ];
    const COLUNAS_ERP_MIUDOS = [...COLUNAS_ERP_DESOSSA, 'CODCONTRATO'];

    const PAYLOAD_DESOSSA = {
      DATAATUAL: '2026-09-30',
      DATAEMISSAO: '2026-09-30',
      CODIGOPRODUTO: '000011',
      TURNO: 1,
      QTDEPC: 2,
      QTDEKG: 22.45,
      QTDECX: 1,
      LANCAMENTO: 'M',
      HORA: '10:20:30',
      GTINFRIGO: 'DESOSSA-GTIN-123',
      USUARIO: 'Usu',
      STATUS: 'N',
      TIPO: 1,
      COD_PRODUTO: 11,
      MARCA: '1',
      LOTE: '0',
      ESTOQUE: 0,
      DATAALTEROU: null,
      HORAALTEROU: null,
      QTDEKG_ANT: 0,
      CONCILIADO: 0,
      UNITARIO: 0,
      VALOR: 0,
      UNIDNEG: '000001',
    };

    for (const [entity, colunas, cargo] of [
      ['embarque', COLUNAS_ERP_EMBARQUE, payload({ DATAVENCIMETO: '2026-09-30' })],
      ['embarquecx', COLUNAS_ERP_EMBARQUE, payload({ DATAVENCIMETO: '2026-09-30' })],
      ['desossa', COLUNAS_ERP_DESOSSA, PAYLOAD_DESOSSA],
      ['miudos', COLUNAS_ERP_MIUDOS, { ...PAYLOAD_DESOSSA, CODCONTRATO: null }],
    ]) {
      const converted = convertMobileSnapshot(entity, cargo);
      for (const coluna of converted.columns) {
        expect(colunas, `${entity}.${coluna} não existe no ERP`).toContain(coluna);
      }
    }
  });
});

describe('MobileFirebirdRepository', () => {
  it('insere e confirma somente depois do commit', async () => {
    const pool = fakePool();
    const repository = new MobileFirebirdRepository(pool);
    const result = await repository.persist('embarque', payload());

    expect(result.status).toBe('accepted');
    expect(result.firebirdCodigo).toBe(7001);
    expect(pool.commit).toHaveBeenCalledTimes(1);
    expect(pool.rollback).not.toHaveBeenCalled();
    const insertSql = pool.queryInTransaction.mock.calls.find(([, sql]) => sql.startsWith('INSERT'))[1];
    expect(insertSql).toContain('GTINFRIGO');
    // O CODIGO local nunca é enviado como coluna do INSERT (o trigger BI do
    // ERP gera). RETURNING CODIGO apenas captura a chave gerada.
    const colunasInsert = insertSql.slice(0, insertSql.indexOf('VALUES'));
    expect(colunasInsert).not.toMatch(/\bCODIGO\b/);
    expect(insertSql).toContain('RETURNING CODIGO');
    // Coluna de vencimento com a grafia do ERP (typo "DATAVENCIMETO").
    // Emitir "DATAVENCIMENTO" provoca -206 Column unknown no Firebird.
    expect(insertSql).toContain('DATAVENCIMETO');
    expect(insertSql).not.toContain('DATAVENCIMENTO');

    // REGRA: o mesmo GTIN marca o pedido como enviado (STATUS='1') no
    // Firebird, na MESMA transacao do INSERT do embarque.
    const updateCall = pool.queryInTransaction.mock.calls.find(([, sql]) => sql.startsWith('UPDATE'));
    expect(updateCall).toBeDefined();
    expect(updateCall[1]).toContain("UPDATE c000056 SET STATUS = '1' WHERE CODIGO = ?");
    expect(updateCall[2]).toEqual(['000029']);
  });

  it('gera codigo e datas de desossa no Firebird', async () => {
    const pool = fakePool();
    const repository = new MobileFirebirdRepository(pool);
    await repository.persist('miudos', {
      CODIGO: 99,
      DATAATUAL: '2020-01-01',
      DATAEMISSAO: '2020-01-01',
      QTDEPC: 1,
      QTDEKG: 12.5,
      HORA: '10:20:30',
      GTINFRIGO: 'MIUDOS-123',
      COD_PRODUTO: 1,
    });

    const insertSql = pool.queryInTransaction.mock.calls.find(([, sql]) => sql.startsWith('INSERT'))[1];
    expect(insertSql.slice(0, insertSql.indexOf('VALUES'))).not.toMatch(/\bCODIGO\b/);
    expect(insertSql).toMatch(/CURRENT_DATE.*CURRENT_DATE/);
  });

  it('reconhece replay equivalente e não insere novamente', async () => {
    const converted = convertMobileSnapshot('embarque', payload());
    const pool = fakePool({ existing: [{ ...converted.values, CODIGO: 7001 }] });
    const repository = new MobileFirebirdRepository(pool);
    const result = await repository.persist('embarque', payload());

    expect(result.status).toBe('already_processed');
    expect(pool.commit).not.toHaveBeenCalled();
    expect(pool.rollback).toHaveBeenCalledTimes(1);
    expect(pool.queryInTransaction.mock.calls.some(([, sql]) => sql.startsWith('INSERT'))).toBe(false);
    expect(pool.queryInTransaction.mock.calls.some(([, sql]) => sql.startsWith('UPDATE'))).toBe(false);
  });

  it('retorna conflito para o mesmo GTIN com dados diferentes', async () => {
    const converted = convertMobileSnapshot('embarque', payload());
    const pool = fakePool({ existing: [{ ...converted.values, QTDEKG: 99, CODIGO: 7001 }] });
    const repository = new MobileFirebirdRepository(pool);
    const result = await repository.persist('embarque', payload());

    expect(result.status).toBe('conflict');
    expect(result.code).toBe('GTIN_CONFLICT');
    expect(pool.queryInTransaction.mock.calls.some(([, sql]) => sql.startsWith('INSERT'))).toBe(false);
    expect(pool.queryInTransaction.mock.calls.some(([, sql]) => sql.startsWith('UPDATE'))).toBe(false);
  });

  it('reconcilia commit ambíguo em uma nova consulta', async () => {
    const converted = convertMobileSnapshot('embarque', payload());
    const pool = fakePool({
      commitError: new Error('connection lost after commit'),
      reconcileRows: [{ ...converted.values, CODIGO: 7001 }],
    });
    const repository = new MobileFirebirdRepository(pool);
    const result = await repository.persist('embarque', payload());

    expect(result.status).toBe('already_processed');
    expect(pool.rollback).not.toHaveBeenCalled();
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  it('mantém estado indeterminado quando commit falha sem reconciliação', async () => {
    const pool = fakePool({
      commitError: new Error('connection lost after commit'),
      reconcileRows: [],
    });
    const repository = new MobileFirebirdRepository(pool);

    await expect(repository.persist('embarque', payload()))
      .rejects.toMatchObject({
        constructor: MobileFirebirdError,
        code: 'FIREBIRD_COMMIT_INDETERMINATE',
        commitAttempted: true,
      });
    expect(pool.rollback).not.toHaveBeenCalled();
  });
});
