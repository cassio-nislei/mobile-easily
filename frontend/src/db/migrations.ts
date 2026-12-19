/**
 * Migrations do schema SQLite.
 *
 * Cada migration roda exatamente uma vez, controlada pelo PRAGMA user_version
 * do banco (versão atual × versão da migration). Comandos de uma mesma
 * migration executam dentro de uma transação — ou tudo aplica, ou nada.
 *
 * As tabelas de negócio (pesagens, configurações, etc.) serão adicionadas
 * aqui, em novas migrations, conforme forem definidas.
 */

import ddlC000007 from './sql/c000007.sql?raw';
import ddlC000100 from './sql/c000100.sql?raw';
import ddlC000025 from './sql/c000025.sql?raw';
import ddlC000056 from './sql/c000056.sql?raw';
import ddlC000057 from './sql/c000057.sql?raw';
import ddlEmbarque from './sql/embarque.sql?raw';
import ddlEmbarqueCx from './sql/embarquecx.sql?raw';
import seedC000007 from './sql/seed_c000007.sql?raw';
import seedC000100 from './sql/seed_c000100.sql?raw';
import seedC000025 from './sql/seed_c000025.sql?raw';
import seedC000056 from './sql/seed_c000056.sql?raw';
import seedC000057 from './sql/seed_c000057.sql?raw';

export interface Migracao {
  /** Versão do schema aplicada por esta migration (PRAGMA user_version) */
  versao: number;
  /** Nome descritivo (aparece no console ao aplicar) */
  nome: string;
  /** Comandos SQL executados dentro de uma transação */
  comandos: string[];
}

export const MIGRACOES: Migracao[] = [
  {
    versao: 1,
    nome: 'Criação da base inicial',
    comandos: [
      // Tabelas de negócio serão adicionadas nas próximas migrations.
      // app_meta guarda metadados internos do aplicativo.
      `CREATE TABLE IF NOT EXISTS app_meta (
        chave TEXT PRIMARY KEY,
        valor TEXT
      )`,
      `INSERT OR IGNORE INTO app_meta (chave, valor)
       VALUES ('criado_em', strftime('%Y-%m-%dT%H:%M:%S', 'now'))`,
    ],
  },
  {
    versao: 2,
    nome: 'Tabela de configurações (chave-valor)',
    comandos: [
      // Armazena todas as configurações do app (Config. Geral, Balança e Servidor)
      `CREATE TABLE IF NOT EXISTS configuracoes (
        chave TEXT PRIMARY KEY,
        valor TEXT,
        atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%S', 'now'))
      )`,
    ],
  },
  {
    versao: 3,
    nome: 'Tabela de clientes C000007 (espelho do ERP)',
    comandos: [
      // DDL completa em ./sql/c000007.sql (mesmo arquivo validado pelo smoke test)
      ddlC000007,
      'CREATE INDEX IF NOT EXISTS idx_c000007_nome ON C000007 (NOME)',
    ],
  },
  {
    versao: 4,
    nome: 'Tabela de estoque C000100 (espelho do ERP)',
    comandos: [
      // DDL completa em ./sql/c000100.sql (mesmo arquivo validado pelo smoke test)
      ddlC000100,
      'CREATE INDEX IF NOT EXISTS idx_c000100_filial ON C000100 (CODFILIAL)',
    ],
  },
  {
    versao: 5,
    nome: 'Tabela de produtos C000025 (espelho do ERP)',
    comandos: [
      // DDL completa em ./sql/c000025.sql (mesmo arquivo validado pelo smoke test)
      ddlC000025,
      'CREATE INDEX IF NOT EXISTS idx_c000025_produto ON C000025 (PRODUTO)',
      'CREATE INDEX IF NOT EXISTS idx_c000025_codbarra ON C000025 (CODBARRA)',
    ],
  },
  {
    versao: 6,
    nome: 'Tabelas de pedido C000056 e itens C000057 (espelho do ERP)',
    comandos: [
      // DDL completa em ./sql/c000056.sql e ./sql/c000057.sql
      // (mesmos arquivos validados pelo smoke test)
      ddlC000056,
      'CREATE INDEX IF NOT EXISTS idx_c000056_cliente ON C000056 (CODCLIENTE)',
      'CREATE INDEX IF NOT EXISTS idx_c000056_data ON C000056 (DATA)',
      ddlC000057,
    ],
  },
  {
    versao: 7,
    nome: 'Tabela de expedição de quartos bovino EMBARQUE (espelho do ERP)',
    comandos: [
      // DDL completa em ./sql/embarque.sql (mesmo arquivo validado pelo smoke test)
      ddlEmbarque,
      'CREATE INDEX IF NOT EXISTS idx_embarque_data ON EMBARQUE (DATAEMISSAO)',
      'CREATE INDEX IF NOT EXISTS idx_embarque_pedido ON EMBARQUE (CODPEDIDO)',
      'CREATE INDEX IF NOT EXISTS idx_embarque_cliente ON EMBARQUE (CODIGOCLIENTE)',
      'CREATE INDEX IF NOT EXISTS idx_embarque_romaneio ON EMBARQUE (ROMANEIO)',
    ],
  },
  {
    versao: 8,
    nome: 'Tabela de expedição de miúdos EMBARQUECX (espelho do ERP)',
    comandos: [
      // DDL completa em ./sql/embarquecx.sql (mesmo arquivo validado pelo smoke test)
      ddlEmbarqueCx,
      'CREATE INDEX IF NOT EXISTS idx_embarquecx_data ON EMBARQUECX (DATAEMISSAO)',
      'CREATE INDEX IF NOT EXISTS idx_embarquecx_pedido ON EMBARQUECX (CODPEDIDO)',
      'CREATE INDEX IF NOT EXISTS idx_embarquecx_cliente ON EMBARQUECX (CODIGOCLIENTE)',
      'CREATE INDEX IF NOT EXISTS idx_embarquecx_romaneio ON EMBARQUECX (ROMANEIO)',
    ],
  },
  {
    versao: 9,
    nome: 'Dados iniciais: cliente Frisago em C000007 (export do ERP)',
    comandos: [
      // INSERT real do ERP em ./sql/seed_c000007.sql — o CODIGO '000001' é
      // reservado a este cliente; os clientes de demonstração usam 900001+.
      seedC000007,
    ],
  },
  {
    versao: 10,
    nome: 'Dados iniciais: 14 produtos de miúdos em C000025 (export do ERP)',
    comandos: [
      // INSERTs reais do ERP em ./sql/seed_c000025.sql — produtos usados
      // nos fluxos de pesagem do app (UNIDADE = KG, USA_BALANCA = 2).
      seedC000025,
    ],
  },
  {
    versao: 11,
    nome: 'Dados iniciais: estoque de 68 produtos em C000100 (export do ERP)',
    comandos: [
      // INSERTs reais do ERP em ./sql/seed_c000100.sql — saldo de estoque da
      // filial '000001' dos 68 produtos do export, com os valores preservados
      // exatamente como exportados (projetados nas 27 colunas do espelho
      // local; os dados de cadastro de produto vivem na C000025).
      seedC000100,
    ],
  },
  {
    versao: 12,
    nome: 'Dados iniciais: pedido 000029 com 14 itens de miúdos (C000056/C000057)',
    comandos: [
      // Pedido + itens em ./sql/seed_c000056.sql e seed_c000057.sql, montados
      // a partir do exemplo real de pedido "gerado automatico pela balança
      // de abate" (cliente 000001 Frisago da C000007, itens = 14 miúdos da
      // C000025). A DATA usa strftime('now') para o pedido ficar datado no
      // dia em que o banco local é criado/migrado.
      seedC000056,
      seedC000057,
    ],
  },
  {
    versao: 13,
    nome: 'Outbox durável de sincronização (mesma tabela do mobile)',
    comandos: [
      // A pesagem web grava a linha em EMBARQUE e o evento de sync nesta
      // tabela na MESMA transação (ver salvarPesagemEmbarque). Sem isso, uma
      // pesagem salva offline nunca chegava ao servidor — a fila antiga em
      // localStorage não tinha quem a alimentasse. Estrutura idêntica à do
      // app mobile (migrations v13+v14 lá), já com os estados terminais
      // rejected/conflict.
      `CREATE TABLE IF NOT EXISTS sync_outbox (
        operation_id TEXT PRIMARY KEY,
        entidade TEXT NOT NULL,
        source_codigo INTEGER,
        payload_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        attempt_count INTEGER NOT NULL DEFAULT 0,
        last_attempt_at TEXT,
        last_error TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        CHECK (status IN ('pending', 'sending', 'accepted', 'failed', 'indeterminate', 'rejected', 'conflict'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sync_outbox_status_created
       ON sync_outbox (status, created_at)`,
      `CREATE INDEX IF NOT EXISTS idx_sync_outbox_source
       ON sync_outbox (entidade, source_codigo)`,
    ],
  },
];
