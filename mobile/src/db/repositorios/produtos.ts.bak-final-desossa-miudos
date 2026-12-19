/**
 * Repositório de produtos (tabela C000025 — espelho do ERP).
 *
 * A interface `Produto` cobre as 231 colunas da tabela. Somente CODIGO é
 * obrigatório; os demais campos são opcionais/nullable, então o upsert
 * aceita objetos parciais (só os campos informados são gravados).
 *
 * NUMERIC/REAL chegam como number; TIMESTAMP/DATE como string ISO;
 * APLICACAO (BLOB de texto) como string; FOTOBD (BLOB binário) como
 * Uint8Array. Nomes preservados exatamente como no ERP (LOCALICAZAO,
 * PESAGEM_AUOTMATICA, ALIQUITA_CREDSN, MARGEM_AGRAGADAUF...).
 */

import { type RegistroUpsert, getAll, getOne, run, salvarUpsert } from '../database';

export interface Produto {
  CODIGO: string;
  CODBARRA?: string | null;
  PRODUTO?: string | null;
  UNIDADE?: string | null;
  DATA_CADASTRO?: string | null;
  CODGRUPO?: string | null;
  CODSUBGRUPO?: string | null;
  CODFORNECEDOR?: string | null;
  CODMARCA?: string | null;
  DATA_ULTIMACOMPRA?: string | null;
  NOTAFISCAL?: string | null;
  PRECOCUSTO?: number | null;
  PRECOVENDA?: number | null;
  DATA_ULTIMAVENDA?: string | null;
  ESTOQUE?: number | null;
  ESTOQUEMINIMO?: number | null;
  CODALIQUOTA?: string | null;
  APLICACAO?: string | null;
  LOCALICAZAO?: string | null;
  PESO?: number | null;
  VALIDADE?: string | null;
  COMISSAO?: number | null;
  USA_BALANCA?: number | null;
  USA_SERIAL?: number | null;
  USA_GRADE?: number | null;
  CODRECEITA?: string | null;
  FOTO?: string | null;
  DATA_ULTIMACOMPRA_ANTERIOR?: string | null;
  NOTAFISCAL_ANTERIOR?: string | null;
  CODFORNECEDOR_ANTERIOR?: string | null;
  PRECOCUSTO_ANTERIOR?: number | null;
  PRECOVENDA_ANTERIOR?: number | null;
  CUSTOMEDIO?: number | null;
  AUTO_APLICACAO?: string | null;
  AUTO_COMPLEMENTO?: string | null;
  DATA_REMARCACAO_CUSTO?: string | null;
  DATA_REMARCACAO_VENDA?: string | null;
  PRECO_PROMOCAO?: number | null;
  DATA_PROMOCAO?: string | null;
  FIM_PROMOCAO?: string | null;
  CST?: string | null;
  CLASSIFICACAO_FISCAL?: string | null;
  NBM?: string | null;
  NCM?: string | null;
  ALIQUOTA?: number | null;
  IPI?: number | null;
  REDUCAO?: number | null;
  QTDE_EMBALAGEM?: number | null;
  TIPO?: string | null;
  PESO_LIQUIDO?: number | null;
  FARMACIA_CONTROLADO?: string | null;
  FARMACIA_APRESENTACAO?: number | null;
  FARMACIA_REGISTRO_MEDICAMENTO?: string | null;
  FARMACIA_PMC?: number | null;
  ULTIMA_ALTERACAO?: string | null;
  ULTIMA_CARGA?: string | null;
  DATA_INVENTARIO?: string | null;
  CUSTO_INVENTARIO?: number | null;
  ESTOQUE_INVENTARIO?: number | null;
  ESTOQUE_ANTERIOR?: number | null;
  PRECOVENDA_NOVO?: number | null;
  USA_RENTABILIDADE?: number | null;
  QUANTIDADE_MINIMA_FAB?: number | null;
  APRESENTACAO?: string | null;
  SITUACAO?: number | null;
  PRECOVENDA1?: number | null;
  PRECOVENDA2?: number | null;
  PRECOVENDA3?: number | null;
  PRECOVENDA4?: number | null;
  PRECOVENDA5?: number | null;
  DESCONTO_PRECOVENDA?: number | null;
  DATA_INVENTARIO_ATUAL?: string | null;
  CUSTO_INVENTARIO_ATUAL?: number | null;
  ESTOQUE_INVENTARIO_ATUAL?: number | null;
  MARGEM_MINIMA?: number | null;
  PISCOFINS?: string | null;
  REFERENCIA_FORNECEDOR?: string | null;
  COMISSAO1?: number | null;
  MARGEM_DESCONTO?: number | null;
  TAMANHO?: string | null;
  COR?: string | null;
  INCIDENCIA_PISCOFINS?: string | null;
  VEIC_CHASSI?: string | null;
  VEIC_SERIE?: string | null;
  VEIC_POTENCIA?: string | null;
  VEIC_PESO_LIQUIDO?: string | null;
  VEIC_PESO_BRUTO?: string | null;
  VEIC_TIPO_COMBUSTIVEL?: string | null;
  VEIC_RENAVAM?: string | null;
  VEIC_ANO_FABRICACAO?: number | null;
  VEIC_ANO_MODELO?: number | null;
  VEIC_TIPO?: string | null;
  VEIC_TIPO_PINTURA?: string | null;
  VEIC_COD_COR?: string | null;
  VEIC_COR?: string | null;
  VEIC_VIN?: string | null;
  VEIC_NUMERO_MOTOR?: string | null;
  VEIC_CMKG?: string | null;
  VEIC_CM3?: string | null;
  VEIC_DISTANCIA_EIXO?: string | null;
  VEIC_COD_MARCA?: string | null;
  VEIC_ESPECIE?: string | null;
  VEIC_CONDICAO?: string | null;
  LOTE_FABRICACAO?: string | null;
  LOTE_VALIDADE?: string | null;
  MARGEM_AGREGADA?: number | null;
  CODBARRA_NOVARTIS?: string | null;
  FARMACIA_DCB?: string | null;
  FARMACIA_ABCFARMA?: string | null;
  FARMACIA_APRESENTACAO_CAIXA?: string | null;
  FARMACIA_PRINCIPIOATIVO?: string | null;
  ULTIMA_COMPRA?: string | null;
  FARMACIA_DATAVIGENCIA?: string | null;
  FARMACIA_TIPO?: string | null;
  USA_COMBUSTIVEL?: string | null;
  REFERENCIA?: string | null;
  PERDA?: number | null;
  COMPOSICAO1?: string | null;
  COMPOSICAO2?: string | null;
  IAT?: string | null;
  IPPT?: string | null;
  SITUACAO_TRIBUTARIA?: string | null;
  FLAG_SIS?: string | null;
  FLAG_ACEITO?: string | null;
  FLAG_EST?: string | null;
  CSOSN?: string | null;
  CODORIGINAL?: string | null;
  CUSTO_ATACADO?: number | null;
  UNIDADE_ATACADO?: string | null;
  QTDE_EMBALAGEMATACADO?: number | null;
  PMARGEM1?: number | null;
  PMARGEM2?: number | null;
  PMARGEM3?: number | null;
  PMARGEM4?: number | null;
  PMARGEM5?: number | null;
  PMARGEMATACADO1?: number | null;
  PMARGEMATACADO2?: number | null;
  PMARGEMATACADO3?: number | null;
  PMARGEMATACADO4?: number | null;
  PMARGEMATACADO5?: number | null;
  PMARGEMATACADO6?: number | null;
  PRECOATACADO1?: number | null;
  PRECOATACADO2?: number | null;
  PRECOATACADO3?: number | null;
  PRECOATACADO4?: number | null;
  PRECOATACADO5?: number | null;
  IND_CFOP?: string | null;
  CFOP_DESC?: string | null;
  USA_LOTE?: number | null;
  IND_CFOP_VENDA_DENTRO?: string | null;
  CODCONTA?: string | null;
  IND_CFOP_VENDA_FORA?: string | null;
  IND_CFOP_DEVOLUCAO_DENTRO?: string | null;
  IND_CFOP_DEVOLUCAO_FORA?: string | null;
  IND_CFOP_GARANTIA_DENTRO?: string | null;
  IND_CFOP_GARANTIA_FORA?: string | null;
  USA_TB_PC?: string | null;
  CEST?: string | null;
  ALIQUITA_CREDSN?: number | null;
  CST_PIS?: string | null;
  CST_COFINS?: string | null;
  ATIVA?: string | null;
  CODGEN?: string | null;
  IMOBILIZADO?: number | null;
  MAX_DESCONTO?: number | null;
  CODORIGEM?: string | null;
  INDICE_PIS?: string | null;
  INDICE_COFINS?: string | null;
  CODIGO_TRIBUTACAO?: number | null;
  ALIQUOTA_ST?: number | null;
  PFCP?: number | null;
  PFCPST?: number | null;
  VTROCO?: number | null;
  ORIGEM?: number | null;
  IND_CFOP_NFCE?: string | null;
  PESAGEM_AUOTMATICA?: string | null;
  NAO_MOVIMENTA_ESTOQUE?: string | null;
  INFORMA_CODIGO_BARRA_XML?: string | null;
  CODIGO_ANP?: string | null;
  FOTOBD?: Uint8Array | null;
  ID_TIPO_SERVICO?: number | null;
  GRUPO_LNG?: string | null;
  PRODUTO_LNG?: string | null;
  CSTUF?: string | null;
  SITUACAO_TRIBUTARIAUF?: string | null;
  ALIQUOTAUF?: number | null;
  MARGEM_AGRAGADAUF?: number | null;
  CSOSNUF?: string | null;
  ALIQUOTA_CREDSNUF?: number | null;
  REDUCAOUF?: number | null;
  CFOPDESCUF?: string | null;
  ALIQUOTAST?: number | null;
  ALIQUOTASTUF?: number | null;
  IDONLINE?: number | null;
  DATAMOV?: string | null;
  TELA_PAINEL?: number | null;
  CODEMPRESA?: number | null;
  VASILHAME?: number | null;
  FIFO?: number | null;
  CODIF?: string | null;
  JUSTDESONERA?: number | null;
  IND_PROP?: number | null;
  IND_CFOP_DEV_COMPRA_DENTRO?: string | null;
  IND_CFOP_DEV_COMPRA_FORA?: string | null;
  CODBALANCA?: string | null;
  CODLOJA?: string | null;
  COMBO?: string | null;
  PIZZA?: string | null;
  PERCGLNN?: number | null;
  PERCGLGNI?: number | null;
  PGLP?: number | null;
  VPART?: number | null;
  ECF_ICMS?: string | null;
  COD_PART?: string | null;
  DESCR_ANP?: string | null;
  ALIQUOTANP?: number | null;
  UFANP?: string | null;
  PISST?: number | null;
  COFINSST?: number | null;
  ALIQUOTA_DIFERIMENTO?: number | null;
  CST_IPI?: string | null;
  CODENQ_IPI?: string | null;
  BASEDESON?: number | null;
  ENGENHARIA_REVERSA?: string | null;
  EXTIPI?: string | null;
  IND_SERVICO?: number | null;
  GRUPOPRODUCAO?: string | null;
  EMBPRIMARIA?: number | null;
  EMBSECUNDARIA?: number | null;
  QTDECAIXAPROD?: number | null;
  UNIDNEG?: string | null;
}

/** Total de produtos cadastrados. */
export function contarProdutos(): number {
  return getOne<{ total: number }>('SELECT COUNT(*) AS total FROM C000025')?.total ?? 0;
}

/** Lista produtos ordenados por descrição (paginado). */
export function listarProdutos(limite = 100, offset = 0): Produto[] {
  return getAll<Produto>(
    'SELECT * FROM C000025 ORDER BY PRODUTO LIMIT ? OFFSET ?',
    [limite, offset],
  );
}

/** Busca um produto pela chave primária CODIGO. */
export function buscarProdutoPorCodigo(codigo: string): Produto | null {
  return getOne<Produto>('SELECT * FROM C000025 WHERE CODIGO = ?', [codigo]);
}

/**
 * Busca um produto ignorando os zeros à esquerda do código
 * ('11' encontra '000011', '000011' encontra '11').
 */
export function buscarProdutoPorCodigoNormalizado(codigo: string): Produto | null {
  return getOne<Produto>(
    "SELECT * FROM C000025 WHERE ltrim(CODIGO, '0') = ltrim(?, '0') LIMIT 1",
    [codigo],
  );
}

/** Busca um produto pelo código de barras (fluxo do scanner). */
export function buscarProdutoPorCodigoBarra(codBarra: string): Produto | null {
  return getOne<Produto>('SELECT * FROM C000025 WHERE CODBARRA = ? LIMIT 1', [codBarra]);
}

/** Busca produtos por PRODUTO, CODBARRA, CODIGO ou REFERENCIA (termo parcial). */
export function buscarProdutos(termo: string, limite = 50): Produto[] {
  const padrao = `%${termo}%`;
  return getAll<Produto>(
    `SELECT * FROM C000025
     WHERE PRODUTO LIKE ? OR CODBARRA LIKE ? OR CODIGO LIKE ? OR REFERENCIA LIKE ?
     ORDER BY PRODUTO
     LIMIT ?`,
    [padrao, padrao, padrao, padrao, limite],
  );
}

/**
 * Grava (insere ou atualiza) um produto. Aceita objeto parcial:
 * apenas os campos informados (além de CODIGO) são gravados.
 */
export function salvarProduto(produto: Produto): void {
  salvarUpsert('C000025', ['CODIGO'], produto as unknown as RegistroUpsert);
}

/** Exclui um produto. Retorna true se existia e foi excluído. */
export function excluirProduto(codigo: string): boolean {
  const existia = buscarProdutoPorCodigo(codigo) !== null;
  run('DELETE FROM C000025 WHERE CODIGO = ?', [codigo]);
  return existia;
}
