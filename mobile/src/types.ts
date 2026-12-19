export type Screen =
  | 'home'
  | 'configuracao'
  | 'config-balanca'
  | 'config-servidor'
  | 'pesagem'
  | 'pesagem-manual'
  | 'lancamento-desossa-miudos'
  | 'sincronizacao'
  | 'relatorios'
  | 'relatorio-detalhado'
  | 'relatorio-producao'
  | 'relatorio-estoque';

export interface Pesagem {
  id: string;
  peso: string;
  tipo: string;
  data: string;
  hora: string;
}