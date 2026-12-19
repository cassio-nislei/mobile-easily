/**
 * Defaults ERP preservados do fluxo original de pesagem.
 *
 * Estes valores são compatibilidade operacional, não uma nova regra de
 * negócio. Alterá-los exige confirmação do contrato do ERP/Firebird.
 */
export const PADROES_EMBARQUE_ERP = {
  placa: 'AAA1234',
  tipoLancamento: 'M',
  consilia: 'N',
  alpha: '1',
  usuario: 'Usu',
  status: 'N',
  codEmpresa: 1,
  setor: 3,
  tipo: null,
  valor: 0.00999999977648258,
  rastreia: 'BANDA01   BOI 000______________________________0',
  flag: 0,
  marca: null,
  unidNeg: '000001',
  qtdeCaixas: 1,
} as const;
