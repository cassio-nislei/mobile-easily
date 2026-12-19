/* index.js — API Express que expõe os dados dos painéis.
 * Endpoints replicam as consultas Firebird usadas no projeto Delphi (Udashboard.pas)
 * e adicionam os novos acompanhamentos: romaneio em tempo real, contas a
 * pagar/receber (hoje/pagas/pendentes/atrasadas) e rendimento de abate.
 *
 * Cada "buscador" (fetch*) tenta a query Firebird real e cai para o mock no catch,
 * retornando { data, source }. As rotas individuais e os endpoints consolidados
 * (/api/dashboard/*) consomem os mesmos buscadores — estes consolidados existem
 * para o futuro app mobile carregar cada tela com uma única chamada.
 */
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const db = require('./db');
const mock = require('./mock');

// Carrega o .env que fica junto ao servidor (server/.env), independente do cwd.
dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
app.use(cors());
app.use(express.json());

// API_PORT é a porta canônica da API (o .env define 3333, alinhado ao proxy do Vite).
// Usamos API_PORT antes de PORT porque o ambiente pode já exportar PORT para outras ferramentas.
const PORT = Number(process.env.API_PORT || process.env.PORT || 3333);

// Mostra o status da conexão no boot
db.attach((err) => {
  if (err) {
    console.log(`[firebird] offline (${err.message}) — usando dados de demonstração.`);
    console.log(`[firebird] Configure .env (FB_DATABASE etc.) e inicie o servidor para dados reais.`);
  } else {
    console.log('[firebird] conectado com sucesso.');
  }
});

// ---------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------

function p(req, name, fallback) {
  const v = req.query[name];
  return v !== undefined && v !== '' ? v : fallback;
}

function ok(res, payload, source) {
  res.json({ ...payload, _source: source || 'mock' });
}

function brl(v) {
  return Number(v || 0);
}

/** Converte as chaves das linhas do Firebird para minúsculas (padrão do mock/client).
 *  O driver está com lowercase_keys: false, então as linhas reais vêm com chaves
 *  maiúsculas (DATA, LOTE, PESO1) — sem isso o client (que lê r.data, r.lote…)
 *  não encontra os campos e as tabelas aparecem vazias no modo Firebird.
 */
function normalize(rows) {
  if (!Array.isArray(rows)) return rows;
  return rows.map((r) => {
    const o = {};
    for (const k of Object.keys(r || {})) o[k.toLowerCase()] = r[k];
    return o;
  });
}

function hojeISO() {
  return new Date().toISOString().slice(0, 10);
}

/** Executa um SQL real; se o banco estiver offline, usa o mock.
 *  Retorna { data, source } — usado pelas rotas individuais e pelos bundles mobile.
 */
async function tryRun(realQuery, mockFn) {
  try {
    return { data: await realQuery(), source: 'firebird' };
  } catch (e) {
    return { data: mockFn(), source: 'mock' };
  }
}

// ---------------------------------------------------------------
// Buscadores de dados (reutilizados pelas rotas e pelos bundles)
// ---------------------------------------------------------------

// /api/resumo — KPIs do Dashboard principal (Dashboard 5)
async function fetchResumo(dataIni, dataFim) {
  const sql = `
    SELECT
      COALESCE((SELECT SUM(ENTRADA) FROM C000044 WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)), 0) AS CAIXA,
      COALESCE((SELECT SUM(VALOR) FROM C000044 WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
                AND MOVIMENTO NOT IN (14,13) AND VALOR > 0), 0) AS TOTAL_ENTRADA,
      COALESCE((SELECT SUM(VALOR) FROM C000044 WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
                AND ((SUBSTRING(HISTORICO FROM 1 FOR 21) <> '**RETIRADA DEPOSITO**')
                 AND (SUBSTRING(HISTORICO FROM 1 FOR 12) <> '**RETIRADA**'))
                AND VALOR < 0), 0) AS TOTAL_SAIDA,
      COALESCE((SELECT SUM(VALORPAGO) FROM C000046 WHERE SITUACAO = 2
                AND CAST(DATA_PAGAMENTO AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)), 0) AS VALOR,
      COALESCE((SELECT SUM(VALOR_PAGO) FROM C000049 WHERE SITUACAO = 2
                AND CAST(DATA_PAGAMENTO AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)), 0) AS VALOR_1,
      COALESCE((SELECT SUM(TOTAL) FROM C000048 WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)), 0) AS VALOR_2,
      COALESCE((SELECT SUM(TOTAL) FROM C000051 WHERE CAST(CONCLUSAO_DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
                AND SITUACAO = 'FECHADA'), 0) AS VALOR_3,
      COALESCE((SELECT SUM(VALOR) FROM C000044 WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
                AND ((SUBSTRING(HISTORICO FROM 1 FOR 21) <> '**RETIRADA DEPOSITO**')
                 AND (SUBSTRING(HISTORICO FROM 1 FOR 12) <> '**RETIRADA**'))
                AND VALOR < 0 AND MOVIMENTO = 2), 0) AS SAIDA_CAIXA,
      COALESCE((SELECT SUM(VALOR) FROM C000044 WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
                AND MOVIMENTO NOT IN (14,13) AND VALOR > 0 AND MOVIMENTO = 15), 0) AS ENTRADA_BANCO
    FROM RDB$DATABASE`;
  const caixaSql = `SELECT COALESCE(SITUACAO, 0) AS SITUACAO, DATA FROM C000045 WHERE CODIGO = '000001'`;

  return tryRun(async () => {
    const [row, caixaRow] = await Promise.all([
      db.queryOne(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) }),
      db.queryOne(caixaSql),
    ]);
    return {
      caixa: brl(row.CAIXA),
      total_entrada: brl(row.TOTAL_ENTRADA),
      total_saida: brl(row.TOTAL_SAIDA),
      contas_pagar: brl(row.VALOR),
      contas_receber: brl(row.VALOR_1),
      vendas: brl(row.VALOR_2),
      os: brl(row.VALOR_3),
      saida_caixa: brl(row.SAIDA_CAIXA),
      entrada_banco: brl(row.ENTRADA_BANCO),
      caixa_status: caixaRow && caixaRow.SITUACAO === 1 ? 'CAIXA ABERTO' : 'CAIXA FECHADO',
      caixa_data: caixaRow ? String(caixaRow.DATA || '') : '',
    };
  }, () => mock.resumo(dataIni, dataFim));
}

// /api/movimento — Entradas x Saídas (pie do Dashboard 5)
async function fetchMovimento(dataIni, dataFim) {
  const sql = `
    SELECT 'Entradas' AS LABEL,
           COALESCE(SUM(VALOR),0) AS VALORES,
           '227,233,235' AS RGB
    FROM C000044
    WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE) AND VALOR > 0
    UNION ALL
    SELECT 'Saídas' AS LABEL,
           COALESCE(SUM(VALOR),0) AS VALORES,
           '255,99,71' AS RGB
    FROM C000044
    WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE) AND VALOR < 0`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) });
    return { dados: rows.map(r => ({ label: r.LABEL, valores: brl(r.VALORES), rgb: r.RGB })) };
  }, () => mock.movimento(dataIni, dataFim));
}

// /api/vendas/mes-atual — linha "Venda Mês Atual"
async function fetchVendasMesAtual(dataIni, dataFim) {
  const sql = `
    SELECT SUM(TOTAL) AS VALOR, DATA,
           COALESCE((SELECT S_DIA FROM SP_DIA_SEMANA(C000048.DATA)), '') AS DIA,
           '30,144,255' AS RGB
    FROM C000048
    WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
    GROUP BY DATA`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) });
    return {
      dados: rows.map(r => ({
        dia: (r.DIA ? r.DIA + ' : ' : '') + String(r.DATA).slice(0, 10),
        data: String(r.DATA).slice(0, 10),
        valor: brl(r.VALOR),
        rgb: r.RGB,
      })).sort((a, b) => a.data.localeCompare(b.data)),
    };
  }, () => mock.vendasMesAtual(dataIni, dataFim));
}

// /api/vendas/mes-anterior — linha "Venda Mês Anterior"
async function fetchVendasMesAnterior(dataIni, dataFim) {
  const sql = `
    SELECT SUM(TOTAL) AS VALOR, DATA,
           COALESCE((SELECT S_DIA FROM SP_DIA_SEMANA(C000048.DATA)), '') AS DIA,
           '255,223,0' AS RGB
    FROM C000048
    WHERE CAST(DATA AS DATE) >= DATEADD(DAY, EXTRACT(DAY FROM CAST(:datax AS DATE)) * -31, CAST(:datax AS DATE))
      AND CAST(DATA AS DATE) <= DATEADD(DAY, EXTRACT(DAY FROM CAST(:datav AS DATE)) * -1, CAST(:datav AS DATE))
    GROUP BY C000048.DATA`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) });
    return {
      dados: rows.map(r => ({
        dia: (r.DIA ? r.DIA + ' : ' : '') + String(r.DATA).slice(0, 10),
        data: String(r.DATA).slice(0, 10),
        valor: brl(r.VALOR),
        rgb: r.RGB,
      })).sort((a, b) => a.data.localeCompare(b.data)),
    };
  }, () => mock.vendasMesAnterior(dataIni, dataFim));
}

// /api/vendas/12meses — barras "Vendas 12 últimos meses" (procedure PRC_VENDAMES)
async function fetchVendas12Meses(dataIni, dataFim) {
  const sql = `
    SELECT SUM(VALOR) AS VALORES, DATAS, MES, ANO, RGB
    FROM PRC_VENDAMES(:datai, :dataf)
    GROUP BY ANO, DATAS, MES, RGB`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datai: db.toFBDate(dataIni), dataf: db.toFBDate(dataFim) });
    return {
      dados: rows.map(r => ({ valores: brl(r.VALORES), datas: r.DATAS, mes: r.MES, ano: r.ANO, rgb: r.RGB }))
        .sort((a, b) => (a.ano - b.ano) || (a.datas - b.datas)),
    };
  }, () => mock.vendas12Meses());
}

// /api/compras-vendas/ano — horizontalBar "Compras e Vendas do ANO" (queryVC)
async function fetchComprasVendasAno() {
  const sql = `
    SELECT DISTINCT 'RESIDUO A RECEBER' AS LABEL,
      (SELECT SUM(VALOR_ORIGINAL) FROM C000049
       WHERE EXTRACT(YEAR FROM DATA_VENCIMENTO) = EXTRACT(YEAR FROM CURRENT_DATE)
         AND EXTRACT(YEAR FROM DATA_EMISSAO) <> EXTRACT(YEAR FROM CURRENT_DATE)) AS VALORES,
      '224,255,255' AS RGB FROM C000049
    WHERE EXTRACT(YEAR FROM DATA_VENCIMENTO) = EXTRACT(YEAR FROM CURRENT_DATE)
      AND EXTRACT(YEAR FROM DATA_EMISSAO) <> EXTRACT(YEAR FROM CURRENT_DATE)
    UNION ALL
    SELECT DISTINCT 'RESIDUO A PAGAR' AS LABEL,
      (SELECT SUM(VALOR) FROM C000046
       WHERE EXTRACT(YEAR FROM DATA_VENCIMENTO) = EXTRACT(YEAR FROM CURRENT_DATE)
         AND EXTRACT(YEAR FROM DATA_EMISSAO) <> EXTRACT(YEAR FROM CURRENT_DATE)) AS VALORES,
      '250,128,114' AS RGB FROM C000046
    WHERE EXTRACT(YEAR FROM DATA_VENCIMENTO) = EXTRACT(YEAR FROM CURRENT_DATE)
      AND EXTRACT(YEAR FROM DATA_EMISSAO) <> EXTRACT(YEAR FROM CURRENT_DATE)
    UNION ALL
    SELECT DISTINCT 'A RECEBER' AS LABEL,
      (SELECT SUM(VALOR_ATUAL) FROM C000049
       WHERE EXTRACT(YEAR FROM C000049.DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 1) AS VALORES,
      '255,228,196' AS RGB FROM C000049
    WHERE EXTRACT(YEAR FROM C000049.DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 1
    UNION ALL
    SELECT DISTINCT 'A PAGAR' AS LABEL,
      (SELECT SUM(VALOR) FROM C000046
       WHERE EXTRACT(YEAR FROM DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 1) AS VALORES,
      '230,230,250' AS RGB FROM C000046
    WHERE EXTRACT(YEAR FROM DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 1
    UNION ALL
    SELECT DISTINCT 'RECEBIDO' AS LABEL,
      (SELECT SUM(VALOR_ORIGINAL) FROM C000049
       WHERE EXTRACT(YEAR FROM C000049.DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 2) AS VALORES,
      '240,255,240' AS RGB FROM C000049
    WHERE EXTRACT(YEAR FROM C000049.DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 2
    UNION ALL
    SELECT DISTINCT 'PAGO' AS LABEL,
      (SELECT SUM(VALOR) FROM C000046
       WHERE EXTRACT(YEAR FROM DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 2) AS VALORES,
      '220,220,220' AS RGB FROM C000046
    WHERE EXTRACT(YEAR FROM DATA_EMISSAO) = EXTRACT(YEAR FROM CURRENT_DATE) AND SITUACAO = 2`;

  return tryRun(async () => {
    const rows = await db.query(sql);
    return { dados: rows.map(r => ({ label: r.LABEL, valores: brl(r.VALORES), rgb: r.RGB })) };
  }, () => mock.comprasVendasAno());
}

// /api/contas/pagar — Acompanhamento de contas a pagar
async function fetchContasPagar() {
  const hoje = hojeISO();
  const sql = `
    SELECT
      (SELECT COALESCE(SUM(VALORPAGO),0) FROM C000046 WHERE CAST(DATA_PAGAMENTO AS DATE) = CAST(:hoje AS DATE)) AS PAGAMENTOS_HOJE,
      (SELECT COUNT(*) FROM C000046 WHERE SITUACAO = 2 AND CAST(DATA_PAGAMENTO AS DATE) = CAST(:hoje AS DATE)) AS QTDE_PAGAS_HOJE,
      (SELECT COALESCE(SUM(VALORPAGO),0) FROM C000046 WHERE SITUACAO = 2 AND CAST(DATA_PAGAMENTO AS DATE) = CAST(:hoje AS DATE)) AS PAGAS_HOJE,
      (SELECT COALESCE(SUM(VALOR),0) FROM C000046 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) >= CAST(:hoje AS DATE)) AS PENDENTES,
      (SELECT COUNT(*) FROM C000046 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) >= CAST(:hoje AS DATE)) AS QTDE_PENDENTES,
      (SELECT COALESCE(SUM(VALOR),0) FROM C000046 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) < CAST(:hoje AS DATE)) AS ATRASADAS,
      (SELECT COUNT(*) FROM C000046 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) < CAST(:hoje AS DATE)) AS QTDE_ATRASADAS,
      (SELECT COALESCE(SUM(VALOR),0) FROM C000046 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) = CAST(:hoje AS DATE)) AS VENCEM_HOJE
    FROM RDB$DATABASE`;

  return tryRun(async () => {
    const row = await db.queryOne(sql, { hoje: db.toFBDate(hoje) });
    return {
      pagamentos_hoje: brl(row.PAGAMENTOS_HOJE),
      qtde_pagas_hoje: row.QTDE_PAGAS_HOJE || 0,
      pagas_hoje: brl(row.PAGAS_HOJE),
      pendentes: brl(row.PENDENTES),
      qtde_pendentes: row.QTDE_PENDENTES || 0,
      atrasadas: brl(row.ATRASADAS),
      qtde_atrasadas: row.QTDE_ATRASADAS || 0,
      vencem_hoje: brl(row.VENCEM_HOJE),
    };
  }, () => mock.contasPagar());
}

// /api/contas/receber — Acompanhamento de contas a receber
async function fetchContasReceber() {
  const hoje = hojeISO();
  const sql = `
    SELECT
      (SELECT COALESCE(SUM(VALOR_PAGO),0) FROM C000049 WHERE CAST(DATA_PAGAMENTO AS DATE) = CAST(:hoje AS DATE)) AS RECEBIDOS_HOJE,
      (SELECT COUNT(*) FROM C000049 WHERE SITUACAO = 2 AND CAST(DATA_PAGAMENTO AS DATE) = CAST(:hoje AS DATE)) AS QTDE_RECEBIDAS_HOJE,
      (SELECT COALESCE(SUM(VALOR_PAGO),0) FROM C000049 WHERE SITUACAO = 2 AND CAST(DATA_PAGAMENTO AS DATE) = CAST(:hoje AS DATE)) AS RECEBIDAS_HOJE,
      (SELECT COALESCE(SUM(VALOR_ATUAL),0) FROM C000049 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) >= CAST(:hoje AS DATE)) AS PENDENTES,
      (SELECT COUNT(*) FROM C000049 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) >= CAST(:hoje AS DATE)) AS QTDE_PENDENTES,
      (SELECT COALESCE(SUM(VALOR_ATUAL),0) FROM C000049 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) < CAST(:hoje AS DATE)) AS ATRASADAS,
      (SELECT COUNT(*) FROM C000049 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) < CAST(:hoje AS DATE)) AS QTDE_ATRASADAS,
      (SELECT COALESCE(SUM(VALOR_ATUAL),0) FROM C000049 WHERE SITUACAO = 1 AND CAST(DATA_VENCIMENTO AS DATE) = CAST(:hoje AS DATE)) AS VENCEM_HOJE
    FROM RDB$DATABASE`;

  return tryRun(async () => {
    const row = await db.queryOne(sql, { hoje: db.toFBDate(hoje) });
    return {
      recebidos_hoje: brl(row.RECEBIDOS_HOJE),
      qtde_recebidas_hoje: row.QTDE_RECEBIDAS_HOJE || 0,
      recebidas_hoje: brl(row.RECEBIDAS_HOJE),
      pendentes: brl(row.PENDENTES),
      qtde_pendentes: row.QTDE_PENDENTES || 0,
      atrasadas: brl(row.ATRASADAS),
      qtde_atrasadas: row.QTDE_ATRASADAS || 0,
      vencem_hoje: brl(row.VENCEM_HOJE),
    };
  }, () => mock.contasReceber());
}

// /api/contas/:tipo/serie — Evolução diária (30 dias)
async function fetchContasSerie(tipo) {
  const hoje = hojeISO();
  const col = tipo === 'pagar'
    ? { tabela: 'C000046', valor: 'VALORPAGO', data: 'DATA_PAGAMENTO' }
    : { tabela: 'C000049', valor: 'VALOR_PAGO', data: 'DATA_PAGAMENTO' };
  const sql = `
    SELECT CAST(${col.data} AS DATE) AS DIA,
           SUM(${col.valor}) AS VALOR
    FROM ${col.tabela}
    WHERE SITUACAO = 2 AND CAST(${col.data} AS DATE) >= DATEADD(DAY, -29, CAST(:hoje AS DATE))
      AND CAST(${col.data} AS DATE) <= CAST(:hoje AS DATE)
    GROUP BY CAST(${col.data} AS DATE)
    ORDER BY 1`;

  return tryRun(async () => {
    const rows = await db.query(sql, { hoje: db.toFBDate(hoje) });
    return { dados: rows.map(r => ({ dia: String(r.DIA).slice(0, 10), valor: brl(r.VALOR) })) };
  }, () => mock.contasSerie(tipo));
}

// /api/estoque/grupos — ListGroup "Estoque por grupo"
async function fetchEstoqueGrupos() {
  const sql = `
    SELECT GRUPO AS LABEL, CAST(SUM(ESTOQUE_ATUAL) AS DECIMAL(15,2)) AS VALORES, ' ' AS RGB
    FROM ESTOQUE_GRUPO GROUP BY GRUPO, CODGRUPO
    UNION ALL
    SELECT 'CARCACAS' AS LABEL, CAST(SUM(BANDA01) + SUM(BANDA02) AS DECIMAL(15,2)) AS VALORES, '' AS RGB
    FROM PR_MAPAS_ESTOQUE`;

  return tryRun(async () => {
    const rows = await db.query(sql);
    // .trim() remove o espaço residual no rótulo (ex.: 'MIUDOS ' no Firebird)
    return { dados: rows.map(r => ({ label: String(r.LABEL || '').trim(), valores: brl(r.VALORES), rgb: r.RGB })) };
  }, () => mock.estoqueGrupos());
}

// /api/estoque/grupo/:grupo — Tabela de estoque por grupo
async function fetchEstoqueGrupo(grupo) {
  const sql = `
    SELECT PRODUTO, CAST(ESTOQUE_INICIAL AS NUMERIC(15,2)) ESTOQUE_INICIAL,
           CAST(ENTRADAS AS NUMERIC(15,2)) ENTRADAS,
           CAST(SAIDAS AS NUMERIC(15,2)) SAIDAS,
           CAST(ESTOQUE_ATUAL AS NUMERIC(15,2)) ESTOQUE_ATUAL,
           GRUPO, TIPO
    FROM ESTOQUE_GRUPO
    WHERE GRUPO = :grupo
    ORDER BY PRODUTO`;

  return tryRun(async () => {
    const rows = await db.query(sql, { grupo });
    return { dados: normalize(rows) };
  }, () => mock.estoqueGrupo(grupo));
}

const SQL_CARCACAS = `
  SELECT DATA, LOTE, SEQ, NOME AS PRODUTOR, DESCRICAO AS GADO,
         PECA AS BANDA01, CAST(BANDA01 AS DECIMAL(15,2)) AS PESO1,
         PECA1 AS BANDA02, CAST(BANDA02 AS DECIMAL(15,2)) AS PESO2
  FROM PR_MAPAS_ESTOQUE`;

// /api/estoque/carcacas e /api/producao/desossa
async function fetchCarcacas() {
  return tryRun(async () => {
    const rows = await db.query(SQL_CARCACAS);
    return { dados: normalize(rows) };
  }, () => mock.carcacas());
}

const SQL_MIUDOS = `
  SELECT m.DATAEMISSAO AS DATA, m.CODIGO, m.CODIGOPRODUTO,
         COALESCE(p.PRODUTO, '') AS PRODUTO, m.TURNO,
         CAST(m.QTDEPC AS INTEGER) AS PECAS,
         CAST(m.QTDEKG AS DECIMAL(15,2)) AS KG,
         CAST(m.QTDECX AS DECIMAL(15,2)) AS CAIXAS,
         m.STATUS
  FROM MIUDOS m
  LEFT JOIN C000025 p ON p.CODIGO = m.CODIGOPRODUTO
  ORDER BY m.DATAEMISSAO DESC, m.CODIGO`;

// /api/estoque/miudos — produção de miúdos (tabela MIUDOS)
async function fetchMiudos() {
  return tryRun(async () => {
    const rows = await db.query(SQL_MIUDOS);
    return { dados: normalize(rows) };
  }, () => mock.miudos());
}

// /api/dre — DRE (Demonstrativo de Resultados)
async function fetchDre(dataIni, dataFim) {
  const sql = `
    SELECT CLASSIFICACAO, MAX(TIPO) AS TIPO, MAX(NOME_CONTA) AS NOME_CONTA,
           SUM(TOTAL) AS TOTAL, CODCONTA
    FROM (
      SELECT C000035.CLASSIFICACAO AS CLASSIFICACAO, C000035.TIPO AS TIPO,
             C000035.CONTA AS NOME_CONTA,
             SUM(C000042.VALOR) AS TOTAL, C000042.CODCONTA
      FROM C000042, C000035
      WHERE C000042.CODCONTA = C000035.CODIGO
        AND C000042.DATA BETWEEN :datai AND :dataf
      GROUP BY CLASSIFICACAO, TIPO, NOME_CONTA, CODCONTA
      UNION
      SELECT C000035.CLASSIFICACAO AS CLASSIFICACAO, C000035.TIPO AS TIPO,
             C000035.CONTA AS NOME_CONTA,
             SUM(C000044.VALOR) AS TOTAL, C000044.CODCONTA
      FROM C000044, C000035
      WHERE C000044.CODCONTA = C000035.CODIGO
        AND C000044.DATA BETWEEN :datai AND :dataf
      GROUP BY CLASSIFICACAO, TIPO, NOME_CONTA, CODCONTA
    ) AS TMP
    GROUP BY CLASSIFICACAO, CODCONTA
    ORDER BY CLASSIFICACAO, CODCONTA`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datai: db.toFBDate(dataIni), dataf: db.toFBDate(dataFim) });
    return {
      dados: rows.map(r => ({
        classificacao: r.CLASSIFICACAO, tipo: r.TIPO, nome_conta: r.NOME_CONTA,
        total: brl(r.TOTAL), codconta: r.CODCONTA,
      })),
    };
  }, () => mock.dre(dataIni, dataFim));
}

// /api/dre/conta/:codconta — Detalhe da conta (queryDREX)
async function fetchDreConta(conta, dataIni, dataFim) {
  const sql = `
    SELECT C000042.DATA, C000042.DATAMOV,
           IIF(C000042.TIPO = 'C', 'RECEITAS', 'DESPESAS') AS TIPO,
           C000042.HISTORICO, C000042.VALOR,
           IIF(C000042.CONCILIAR = 0, 'NÃO CONFERIDO', 'CONFERIDO') AS CONCILIAR,
           C000013.BANCO, C000041.NOME_AGENCIA, C000035.CONTA, C000042.DOCUMENTO
    FROM C000042
    INNER JOIN C000041 ON (C000041.CODIGO = C000042.CODCONTACORRENTE)
    INNER JOIN C000013 ON (C000013.NUMERO = C000041.CODBANCO)
    INNER JOIN C000035 ON (C000035.CODIGO = C000042.CODCONTA)
    WHERE CAST(C000042.DATA AS DATE) BETWEEN CAST(:datai AS DATE) AND CAST(:dataf AS DATE)
      AND C000042.CODCONTA = :conta
    ORDER BY C000042.DATA DESC`;

  const sql2 = `
    SELECT CAST(C000044.DATA AS DATE) AS DATA,
           COALESCE((SELECT S_TP_PGTO FROM SP_TP_PGTO(C000044.MOVIMENTO)), '') AS TIPO,
           C000044.HISTORICO, C000044.VALOR, C000044.ENTRADA, C000044.SAIDA,
           C000044.CODCAIXA, C000044.CODOPERADOR, C000035.CONTA
    FROM C000044
    INNER JOIN C000035 ON (C000035.CODIGO = C000044.CODCONTA)
    WHERE CAST(C000044.DATA AS DATE) BETWEEN CAST(:datai AS DATE) AND CAST(:dataf AS DATE)
      AND C000044.CODCONTA = :conta
    ORDER BY C000044.DATA DESC`;

  try {
    const rows = await db.query(sql, { datai: db.toFBDate(dataIni), dataf: db.toFBDate(dataFim), conta });
    return { data: { dados: normalize(rows) }, source: 'firebird' };
  } catch (e) {
    try {
      const rows2 = await db.query(sql2, { datai: db.toFBDate(dataIni), dataf: db.toFBDate(dataFim), conta });
      return { data: { dados: normalize(rows2) }, source: 'firebird' };
    } catch (e2) {
      return { data: mock.dreConta(conta), source: 'mock' };
    }
  }
}

// /api/romaneio — Acompanhamento em tempo real do romaneio de abate
async function fetchRomaneio(data) {
  const resumoSql = `
    SELECT COUNT(*) AS ANIMAIS,
           COUNT(DISTINCT LOTE) AS LOTES,
           COALESCE(SUM(CASE WHEN BANDA01 > 0 AND BANDA02 > 0 THEN BANDA01 + BANDA02
                             WHEN BANDA01 > 0 AND BANDA02 = 0 THEN BANDA01 * 2
                             WHEN BANDA02 > 0 AND BANDA01 = 0 THEN BANDA02 * 2
                             ELSE 0 END), 0) AS PESO_CARCACA,
           COALESCE(SUM(BANDA01) + SUM(BANDA02), 0) AS PESO_REAL
    FROM ROMANEIO
    WHERE DATA = :data`;

  const horasSql = `
    SELECT EXTRACT(HOUR FROM HORA) AS HORA,
           COUNT(*) AS ANIMAIS,
           COALESCE(SUM(BANDA01), 0) AS BANDA1,
           COALESCE(SUM(BANDA02), 0) AS BANDA2,
           COALESCE(SUM(BANDA01) + SUM(BANDA02), 0) AS PESO
    FROM ROMANEIO
    WHERE DATA = :data
    GROUP BY EXTRACT(HOUR FROM HORA)
    ORDER BY 1`;

  const lotesSql = `
    SELECT LOTE, COUNT(*) AS ANIMAIS,
           COALESCE(SUM(BANDA01) + SUM(BANDA02), 0) AS PESO
    FROM ROMANEIO
    WHERE DATA = :data
    GROUP BY LOTE
    ORDER BY LOTE`;

  return tryRun(async () => {
    const [resumo, horas, lotes] = await Promise.all([
      db.queryOne(resumoSql, { data: db.toFBDate(data) }),
      db.query(horasSql, { data: db.toFBDate(data) }),
      db.query(lotesSql, { data: db.toFBDate(data) }),
    ]);
    return {
      data,
      resumo: {
        animais: resumo ? resumo.ANIMAIS || 0 : 0,
        lotes: resumo ? resumo.LOTES || 0 : 0,
        peso_carcaca: brl(resumo ? resumo.PESO_CARCACA : 0),
        peso_real: brl(resumo ? resumo.PESO_REAL : 0),
      },
      por_hora: horas.map(r => ({ hora: String(r.HORA).padStart(2, '0') + ':00', animais: r.ANIMAIS || 0, banda1: brl(r.BANDA1), banda2: brl(r.BANDA2), peso: brl(r.PESO) })),
      lotes: lotes.map(r => ({ lote: r.LOTE, animais: r.ANIMAIS || 0, peso: brl(r.PESO) })),
    };
  }, () => mock.romaneio(data));
}

// /api/romaneio/real-time — ponto para polling do gráfico em tempo real
async function fetchRomaneioRealtime() {
  return tryRun(async () => {
    const data = await new Promise((resolve) => {
      db.attach((err) => resolve(!err));
    });
    if (!data) throw new Error('offline');
    const sql = `
      SELECT EXTRACT(HOUR FROM HORA) AS HORA,
             COUNT(*) AS ANIMAIS,
             COALESCE(SUM(BANDA01), 0) AS BANDA1,
             COALESCE(SUM(BANDA02), 0) AS BANDA2,
             COALESCE(SUM(BANDA01) + SUM(BANDA02), 0) AS PESO
      FROM ROMANEIO
      WHERE DATA = CURRENT_DATE
      GROUP BY EXTRACT(HOUR FROM HORA)
      ORDER BY 1`;
    const rows = await db.query(sql);
    const pontos = Array.from({ length: 24 }, (_, h) => {
      const found = rows.find(r => Number(r.HORA) === h);
      return {
        hora: h,
        animais: found ? found.ANIMAIS || 0 : 0,
        banda1: found ? brl(found.BANDA1) : 0,
        banda2: found ? brl(found.BANDA2) : 0,
        peso: found ? brl(found.PESO) : 0,
      };
    });
    return { pontos, agora: new Date().toISOString() };
  }, () => mock.romaneioRealtime());
}

// /api/rendimento/diario — Projeção de rendimento de abate do dia
async function fetchRendimentoDiario(data) {
  return tryRun(async () => {
    const rows = await db.query('SELECT * FROM SPR_RENDIMENTO_ABATE_DIARIO(:data)', { data: db.toFBDate(data) });
    return { dados: rows.map(r => ({
      descricao: r.DESCRICAO, peso_esperado: brl(r.PESO_ESPERADO),
      proporcao_usada: brl(r.PROPORCAO_USADA), peso_alcancado: brl(r.PESO_ALCANCADO),
      diferenca: brl(r.DIFERENCA), perc_alcancado: brl(r.PERC_ALCANCADO),
      perc_a_alcancar: brl(r.PERC_A_ALCANCAR),
    })) };
  }, () => mock.rendimentoDiario(data));
}

// /api/rendimento/contrato — Projeção por contrato
async function fetchRendimentoContrato(codcont) {
  return tryRun(async () => {
    const rows = await db.query('SELECT * FROM SPR_RELATORIO_RENDIMENTO_ABATE(:codcont)', { codcont: Number(codcont) });
    return { dados: rows.map(r => ({
      descricao: r.DESCRICAO, peso_esperado: brl(r.PESO_ESPERADO),
      proporcao_usada: brl(r.PROPORCAO_USADA), peso_alcancado: brl(r.PESO_ALCANCADO),
      diferenca: brl(r.DIFERENCA), perc_alcancado: brl(r.PERC_ALCANCADO),
      perc_a_alcancar: brl(r.PERC_A_ALCANCAR),
    })) };
  }, () => mock.rendimentoContrato(codcont));
}

// /api/rendimento/parametros — Tabela de parâmetros de rendimento
async function fetchParametrosRendimento() {
  return tryRun(async () => {
    const rows = await db.query(`
      SELECT COD_PRODUTO, NOME_PRODUTO, CATEGORIA_PRODUTO,
             PERCENTUAL_RENDIMENTO, PESO_ESTIMADO_KG
      FROM PARAMETRO_RENDIMENTO_ABATE
      ORDER BY CATEGORIA_PRODUTO, PERCENTUAL_RENDIMENTO DESC`);
    return { dados: rows.map(r => ({
      cod_produto: r.COD_PRODUTO, nome_produto: r.NOME_PRODUTO,
      categoria_produto: r.CATEGORIA_PRODUTO,
      percentual_rendimento: brl(r.PERCENTUAL_RENDIMENTO),
      peso_estimado_kg: brl(r.PESO_ESTIMADO_KG),
    })) };
  }, () => mock.parametrosRendimento());
}

// /api/dashboard/atividades — dados para a tabela "Registros de Atividades"
async function fetchAtividades(dataIni, dataFim) {
  const sql = `
    SELECT FIRST 20 DATA, TOTAL, CODCLIENTE, CODVENDEDOR, HORARIO, SITUACAO
    FROM C000048
    WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
    ORDER BY DATA DESC`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) });
    return {
      dados: rows.map(r => ({
        data: String(r.DATA).slice(0, 10), total: brl(r.TOTAL),
        codcliente: r.CODCLIENTE, codvendedor: r.CODVENDEDOR,
        horario: r.HORARIO, situacao: r.SITUACAO,
      })),
    };
  }, () => mock.atividades());
}

// /api/vendas/resumo — KPIs do painel de vendas (nº vendas, ticket médio)
async function fetchVendasResumo(dataIni, dataFim) {
  const sql = `
    SELECT COUNT(*) AS QTDE,
           COUNT(DISTINCT CAST(DATA AS DATE)) AS DIAS,
           COALESCE(SUM(TOTAL), 0) AS TOTAL,
           COALESCE(AVG(TOTAL), 0) AS TICKET_MEDIO
    FROM C000048
    WHERE CAST(DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)`;

  return tryRun(async () => {
    const row = await db.queryOne(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) });
    return {
      qtde: row.QTDE || 0,
      dias: row.DIAS || 0,
      total: brl(row.TOTAL),
      ticket_medio: brl(row.TICKET_MEDIO),
    };
  }, () => mock.vendasResumo(dataIni, dataFim));
}

// /api/vendas/vendedores — vendas por vendedor no período (C000048 × C000008)
async function fetchVendasVendedores(dataIni, dataFim) {
  const sql = `
    SELECT C000048.CODVENDEDOR AS CODIGO,
           COALESCE(MAX(V.NOME), 'VENDEDOR ' || C000048.CODVENDEDOR) AS NOME,
           COUNT(*) AS QTDE,
           COALESCE(SUM(C000048.TOTAL), 0) AS TOTAL
    FROM C000048
    LEFT JOIN C000008 V ON V.CODIGO = C000048.CODVENDEDOR
    WHERE CAST(C000048.DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
    GROUP BY C000048.CODVENDEDOR
    ORDER BY TOTAL DESC`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) });
    const rgbs = ['30,144,255', '26,187,156', '242,112,91', '255,209,102', '153,102,255', '75,192,192', '255,159,64', '90,142,244'];
    return {
      dados: rows.map((r, i) => ({
        codigo: r.CODIGO, nome: r.NOME, qtde: r.QTDE || 0,
        total: brl(r.TOTAL), rgb: rgbs[i % rgbs.length],
      })),
    };
  }, () => mock.vendasVendedores(dataIni, dataFim));
}

// /api/vendas/clientes — top clientes por venda no período (C000048 × C000007)
async function fetchVendasClientes(dataIni, dataFim) {
  const sql = `
    SELECT FIRST 10 C000048.CODCLIENTE AS CODIGO,
           COALESCE(MAX(CL.NOME), 'CLIENTE ' || C000048.CODCLIENTE) AS NOME,
           COUNT(*) AS QTDE,
           COALESCE(SUM(C000048.TOTAL), 0) AS TOTAL
    FROM C000048
    LEFT JOIN C000007 CL ON CL.CODIGO = C000048.CODCLIENTE
    WHERE CAST(C000048.DATA AS DATE) BETWEEN CAST(:datax AS DATE) AND CAST(:datav AS DATE)
    GROUP BY C000048.CODCLIENTE
    ORDER BY TOTAL DESC`;

  return tryRun(async () => {
    const rows = await db.query(sql, { datax: db.toFBDate(dataIni), datav: db.toFBDate(dataFim) });
    const rgbs = ['30,144,255', '26,187,156', '242,112,91', '255,209,102', '90,142,244', '255,99,71', '75,192,192', '153,102,255', '255,159,64', '54,162,235'];
    return {
      dados: rows.map((r, i) => ({
        codigo: r.CODIGO, nome: r.NOME, qtde: r.QTDE || 0,
        total: brl(r.TOTAL), rgb: rgbs[i % rgbs.length],
      })),
    };
  }, () => mock.vendasClientes(dataIni, dataFim));
}

// ---------------------------------------------------------------
// Rotas individuais
// ---------------------------------------------------------------

app.get('/api/health', (req, res) => {
  const available = db.isAvailable();
  res.json({
    online: available,
    mock: !available,
    message: available ? 'Conectado ao Firebird' : 'Firebird offline — usando dados de demonstração',
    lastError: db.getLastError() ? String(db.getLastError().message || '') : null,
  });
});

app.get('/api/resumo', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchResumo(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/movimento', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchMovimento(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/vendas/mes-atual', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchVendasMesAtual(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/vendas/mes-anterior', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchVendasMesAnterior(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/vendas/12meses', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchVendas12Meses(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/compras-vendas/ano', async (req, res) => {
  const { data, source } = await fetchComprasVendasAno();
  ok(res, data, source);
});

app.get('/api/contas/pagar', async (req, res) => {
  const { data, source } = await fetchContasPagar();
  ok(res, data, source);
});

app.get('/api/contas/receber', async (req, res) => {
  const { data, source } = await fetchContasReceber();
  ok(res, data, source);
});

app.get('/api/contas/pagar/serie', async (req, res) => {
  const { data, source } = await fetchContasSerie('pagar');
  ok(res, data, source);
});

app.get('/api/contas/receber/serie', async (req, res) => {
  const { data, source } = await fetchContasSerie('receber');
  ok(res, data, source);
});

app.get('/api/estoque/grupos', async (req, res) => {
  const { data, source } = await fetchEstoqueGrupos();
  ok(res, data, source);
});

app.get('/api/estoque/grupo/:grupo', async (req, res) => {
  const { data, source } = await fetchEstoqueGrupo(req.params.grupo);
  ok(res, data, source);
});

app.get('/api/estoque/carcacas', async (req, res) => {
  const { data, source } = await fetchCarcacas();
  ok(res, data, source);
});

app.get('/api/estoque/miudos', async (req, res) => {
  const { data, source } = await fetchMiudos();
  ok(res, data, source);
});

app.get('/api/producao/desossa', async (req, res) => {
  const { data, source } = await fetchCarcacas();
  ok(res, data, source);
});

app.get('/api/dre', async (req, res) => {
  const dataIni = p(req, 'dataIni', `${new Date().getFullYear()}-01-01`);
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchDre(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/dre/conta/:codconta', async (req, res) => {
  const conta = req.params.codconta;
  const dataIni = p(req, 'dataIni', `${new Date().getFullYear()}-01-01`);
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchDreConta(conta, dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/romaneio', async (req, res) => {
  const data = p(req, 'data', hojeISO());
  const { data: payload, source } = await fetchRomaneio(data);
  ok(res, payload, source);
});

app.get('/api/romaneio/real-time', async (req, res) => {
  const { data, source } = await fetchRomaneioRealtime();
  ok(res, data, source);
});

app.get('/api/rendimento/diario', async (req, res) => {
  const data = p(req, 'data', hojeISO());
  const { data: payload, source } = await fetchRendimentoDiario(data);
  ok(res, payload, source);
});

app.get('/api/rendimento/contrato', async (req, res) => {
  const codcont = p(req, 'codcont', '1');
  const { data, source } = await fetchRendimentoContrato(codcont);
  ok(res, data, source);
});

app.get('/api/rendimento/parametros', async (req, res) => {
  const { data, source } = await fetchParametrosRendimento();
  ok(res, data, source);
});

app.get('/api/dashboard/atividades', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchAtividades(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/vendas/resumo', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchVendasResumo(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/vendas/vendedores', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchVendasVendedores(dataIni, dataFim);
  ok(res, data, source);
});

app.get('/api/vendas/clientes', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const { data, source } = await fetchVendasClientes(dataIni, dataFim);
  ok(res, data, source);
});

// ---------------------------------------------------------------
// Endpoints consolidados (mobile) — cada tela em uma única chamada
// ---------------------------------------------------------------

// Visão Geral: tudo que a tela principal precisa em um request
app.get('/api/dashboard/principal', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const [resumo, movimento, ma, mp, v12, cv, eg, cp, cr, atv] = await Promise.all([
    fetchResumo(dataIni, dataFim),
    fetchMovimento(dataIni, dataFim),
    fetchVendasMesAtual(dataIni, dataFim),
    fetchVendasMesAnterior(dataIni, dataFim),
    fetchVendas12Meses(dataIni, dataFim),
    fetchComprasVendasAno(),
    fetchEstoqueGrupos(),
    fetchContasPagar(),
    fetchContasReceber(),
    fetchAtividades(dataIni, dataFim),
  ]);
  res.json({
    resumo: resumo.data,
    movimento: movimento.data,
    vendas_mes_atual: ma.data,
    vendas_mes_anterior: mp.data,
    vendas_12_meses: v12.data,
    compras_vendas_ano: cv.data,
    estoque_grupos: eg.data,
    contas: { pagar: cp.data, receber: cr.data },
    atividades: atv.data,
    _source: resumo.source,
    _sources: {
      resumo: resumo.source, movimento: movimento.source,
      vendas_mes_atual: ma.source, vendas_mes_anterior: mp.source,
      vendas_12_meses: v12.source, compras_vendas_ano: cv.source,
      estoque_grupos: eg.source, contas_pagar: cp.source,
      contas_receber: cr.source, atividades: atv.source,
    },
  });
});

// Contas: pagar + receber + séries de 30 dias
app.get('/api/dashboard/contas', async (req, res) => {
  const [cp, cr, cps, crs] = await Promise.all([
    fetchContasPagar(),
    fetchContasReceber(),
    fetchContasSerie('pagar'),
    fetchContasSerie('receber'),
  ]);
  res.json({
    pagar: cp.data,
    receber: cr.data,
    pagar_serie: cps.data,
    receber_serie: crs.data,
    _source: cp.source,
    _sources: { pagar: cp.source, receber: cr.source, pagar_serie: cps.source, receber_serie: crs.source },
  });
});

// Estoque: grupos + carcaças + produção de desossa + produção de miúdos
app.get('/api/dashboard/estoque', async (req, res) => {
  const [eg, carc, desossa, miudos] = await Promise.all([
    fetchEstoqueGrupos(),
    fetchCarcacas(),
    fetchCarcacas(),
    fetchMiudos(),
  ]);
  res.json({
    grupos: eg.data,
    carcacas: carc.data,
    desossa: desossa.data,
    miudos: miudos.data,
    _source: eg.source,
    _sources: { grupos: eg.source, carcacas: carc.source, desossa: desossa.source, miudos: miudos.source },
  });
});

// Romaneio: resumo do dia + pontos em tempo real
app.get('/api/dashboard/romaneio', async (req, res) => {
  const data = p(req, 'data', hojeISO());
  const [rom, rt] = await Promise.all([fetchRomaneio(data), fetchRomaneioRealtime()]);
  res.json({
    romaneio: rom.data,
    real_time: rt.data,
    _source: rom.source,
    _sources: { romaneio: rom.source, real_time: rt.source },
  });
});

// Rendimento: diário + contrato + parâmetros
app.get('/api/dashboard/rendimento', async (req, res) => {
  const data = p(req, 'data', hojeISO());
  const codcont = p(req, 'codcont', '1');
  const [rd, rc, rp] = await Promise.all([
    fetchRendimentoDiario(data),
    fetchRendimentoContrato(codcont),
    fetchParametrosRendimento(),
  ]);
  res.json({
    diario: rd.data,
    contrato: rc.data,
    parametros: rp.data,
    _source: rd.source,
    _sources: { diario: rd.source, contrato: rc.source, parametros: rp.source },
  });
});

// Financeiro: fluxo de caixa + contas a pagar/receber + DRE + compras x vendas do ano
app.get('/api/dashboard/financeiro', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const [resumo, movimento, cp, cr, cps, crs, dre, cv] = await Promise.all([
    fetchResumo(dataIni, dataFim),
    fetchMovimento(dataIni, dataFim),
    fetchContasPagar(),
    fetchContasReceber(),
    fetchContasSerie('pagar'),
    fetchContasSerie('receber'),
    fetchDre(dataIni, dataFim),
    fetchComprasVendasAno(),
  ]);
  res.json({
    resumo: resumo.data,
    movimento: movimento.data,
    contas: { pagar: cp.data, receber: cr.data },
    pagar_serie: cps.data,
    receber_serie: crs.data,
    dre: dre.data,
    compras_vendas_ano: cv.data,
    _source: resumo.source,
    _sources: {
      resumo: resumo.source, movimento: movimento.source,
      contas_pagar: cp.source, contas_receber: cr.source,
      pagar_serie: cps.source, receber_serie: crs.source,
      dre: dre.source, compras_vendas_ano: cv.source,
    },
  });
});

// Vendas: resumo + comparativos + vendedores + clientes + atividades
app.get('/api/dashboard/vendas', async (req, res) => {
  const dataIni = p(req, 'dataIni', hojeISO());
  const dataFim = p(req, 'dataFim', hojeISO());
  const [vr, ma, mp, v12, vv, vc, cv, atv] = await Promise.all([
    fetchVendasResumo(dataIni, dataFim),
    fetchVendasMesAtual(dataIni, dataFim),
    fetchVendasMesAnterior(dataIni, dataFim),
    fetchVendas12Meses(dataIni, dataFim),
    fetchVendasVendedores(dataIni, dataFim),
    fetchVendasClientes(dataIni, dataFim),
    fetchComprasVendasAno(),
    fetchAtividades(dataIni, dataFim),
  ]);
  res.json({
    resumo: vr.data,
    vendas_mes_atual: ma.data,
    vendas_mes_anterior: mp.data,
    vendas_12_meses: v12.data,
    vendedores: vv.data,
    clientes: vc.data,
    compras_vendas_ano: cv.data,
    atividades: atv.data,
    _source: vr.source,
    _sources: {
      resumo: vr.source, vendas_mes_atual: ma.source, vendas_mes_anterior: mp.source,
      vendas_12_meses: v12.source, vendedores: vv.source, clientes: vc.source,
      compras_vendas_ano: cv.source, atividades: atv.source,
    },
  });
});

// Produção e Rendimento: romaneio (abate) + carcaças + desossa + rendimento do dia
app.get('/api/dashboard/producao', async (req, res) => {
  const data = p(req, 'data', hojeISO());
  const [rom, rt, carc, desossa, rd, eg] = await Promise.all([
    fetchRomaneio(data),
    fetchRomaneioRealtime(),
    fetchCarcacas(),
    fetchCarcacas(),
    fetchRendimentoDiario(data),
    fetchEstoqueGrupos(),
  ]);
  res.json({
    romaneio: rom.data,
    real_time: rt.data,
    carcacas: carc.data,
    desossa: desossa.data,
    rendimento: rd.data,
    estoque_grupos: eg.data,
    _source: rom.source,
    _sources: {
      romaneio: rom.source, real_time: rt.source, carcacas: carc.source,
      desossa: desossa.source, rendimento: rd.source, estoque_grupos: eg.source,
    },
  });
});

app.listen(PORT, () => {
  console.log(`[api] Painéis BSSI — API rodando em http://localhost:${PORT}`);
});
