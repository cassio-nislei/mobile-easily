/**
 * Repositório de clientes (tabela C000007 — espelho do ERP).
 *
 * A interface `Cliente` cobre as 107 colunas da tabela. Somente CODIGO é
 * obrigatório; os demais campos são opcionais/nullable, então o upsert
 * aceita objetos parciais (só os campos informados são gravados).
 *
 * NUMERIC(15,2) chega como number; TIMESTAMP como string ISO; HISTORICO
 * (BLOB SUB_TYPE 0) como Uint8Array; FOTO2 (BLOB de texto) como string.
 */

import { type RegistroUpsert, getAll, getOne, run, salvarUpsert } from '../database';

export interface Cliente {
  CODIGO: string;
  NOME?: string | null;
  APELIDO?: string | null;
  ENDERECO?: string | null;
  BAIRRO?: string | null;
  CIDADE?: string | null;
  UF?: string | null;
  CEP?: string | null;
  COMPLEMENTO?: string | null;
  MORADIA?: number | null;
  TIPO?: number | null;
  SITUACAO?: number | null;
  TELEFONE1?: string | null;
  TELEFONE2?: string | null;
  TELEFONE3?: string | null;
  CELULAR?: string | null;
  EMAIL?: string | null;
  RG?: string | null;
  CPF?: string | null;
  FILIACAO?: string | null;
  ESTADOCIVIL?: string | null;
  CONJUGE?: string | null;
  PROFISSAO?: string | null;
  EMPRESA?: string | null;
  RENDA?: number | null;
  LIMITE?: number | null;
  REF1?: string | null;
  REF2?: string | null;
  CODVENDEDOR?: string | null;
  DATA_CADASTRO?: string | null;
  DATA_ULTIMACOMPRA?: string | null;
  OBS1?: string | null;
  OBS2?: string | null;
  OBS3?: string | null;
  OBS4?: string | null;
  OBS5?: string | null;
  OBS6?: string | null;
  NASCIMENTO?: string | null;
  CODREGIAO?: string | null;
  CODCONVENIO?: string | null;
  CODUSUARIO?: string | null;
  NUMERO?: string | null;
  RG_ORGAO?: string | null;
  RG_ESTADO?: string | null;
  RG_EMISSAO?: string | null;
  SEXO?: string | null;
  HISTORICO?: Uint8Array | null;
  PREVISAO?: string | null;
  CNAE?: string | null;
  COD_MUNICIPIO_IBGE?: string | null;
  IBGE?: string | null;
  TAMANHO_CALCA?: string | null;
  TAMANHO_BLUSA?: string | null;
  TAMANHO_SAPATO?: string | null;
  CORRESP_ENDERECO?: string | null;
  CORRESP_BAIRRO?: string | null;
  CORRESP_CIDADE?: string | null;
  CORRESP_UF?: string | null;
  CORRESP_CEP?: string | null;
  CORRESP_COMPLEMENTO?: string | null;
  RG_PRODUTOR?: string | null;
  RESP1_NOME?: string | null;
  RESP1_CPF?: string | null;
  RESP1_RG?: string | null;
  RESP1_PROFISSAO?: string | null;
  RESP1_ESTADO_CIVIL?: string | null;
  RESP1_ENDERECO?: string | null;
  RESP1_BAIRRO?: string | null;
  RESP1_CIDADE?: string | null;
  RESP1_UF?: string | null;
  RESP1_CEP?: string | null;
  RESP2_NOME?: string | null;
  RESP2_CPF?: string | null;
  RESP2_RG?: string | null;
  RESP2_PROFISSAO?: string | null;
  RESP2_ESTADO_CIVIL?: string | null;
  RESP2_ENDERECO?: string | null;
  RESP2_BAIRRO?: string | null;
  RESP2_CIDADE?: string | null;
  RESP2_UF?: string | null;
  RESP2_CEP?: string | null;
  FOTO?: string | null;
  CONDPGTO?: string | null;
  PFCPUFDEST?: number | null;
  PICMSUFDEST?: number | null;
  PICMSINTER?: number | null;
  PICMSINTERPART?: number | null;
  CODFIDELIDADE?: number | null;
  TOTALGERAL?: string | null;
  FOTO2?: string | null;
  CODFILIAL?: string | null;
  CODLOCAL?: string | null;
  LIMITE_ANT?: number | null;
  NOME_CONTATO?: string | null;
  SITUACAO2?: number | null;
  FILIACAO2?: string | null;
  CPAIS?: string | null;
  DPAIS?: string | null;
  TIPO_IE?: string | null;
  CONSUMIDOR_FINAL?: string | null;
  TIPO_PRECO?: number | null;
  CREDITO?: number | null;
  CODGRUPOPGTO?: number | null;
  TIPO_TABELA?: string | null;
  UNIDNEG?: string | null;
  CODABATECLI?: number | null;
  CODORIGEM?: number | null;
}

/** Total de clientes cadastrados. */
export function contarClientes(): number {
  return getOne<{ total: number }>('SELECT COUNT(*) AS total FROM C000007')?.total ?? 0;
}

/** Lista clientes ordenados por NOME (paginado). */
export function listarClientes(limite = 100, offset = 0): Cliente[] {
  return getAll<Cliente>(
    'SELECT * FROM C000007 ORDER BY NOME LIMIT ? OFFSET ?',
    [limite, offset],
  );
}

/** Busca um cliente pela chave primária CODIGO. */
export function buscarClientePorCodigo(codigo: string): Cliente | null {
  return getOne<Cliente>('SELECT * FROM C000007 WHERE CODIGO = ?', [codigo]);
}

/** Busca clientes por NOME, APELIDO, CPF ou CODIGO (termo parcial). */
export function buscarClientes(termo: string, limite = 50): Cliente[] {
  const padrao = `%${termo}%`;
  return getAll<Cliente>(
    `SELECT * FROM C000007
     WHERE NOME LIKE ? OR APELIDO LIKE ? OR CPF LIKE ? OR CODIGO LIKE ?
     ORDER BY NOME
     LIMIT ?`,
    [padrao, padrao, padrao, padrao, limite],
  );
}

/**
 * Grava (insere ou atualiza) um cliente. Aceita objeto parcial:
 * apenas os campos informados (além de CODIGO) são gravados — os demais
 * permanecem como estão (numa atualização) ou assumem DEFAULT/NULL (numa inserção).
 */
export function salvarCliente(cliente: Cliente): void {
  salvarUpsert('C000007', ['CODIGO'], cliente as unknown as RegistroUpsert);
}

/** Exclui um cliente. Retorna true se existia e foi excluído. */
export function excluirCliente(codigo: string): boolean {
  const existia = buscarClientePorCodigo(codigo) !== null;
  run('DELETE FROM C000007 WHERE CODIGO = ?', [codigo]);
  return existia;
}
