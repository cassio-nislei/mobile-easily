export type Screen =
  | 'home'
  | 'configuracao'
  | 'config-balanca'
  | 'config-servidor'
  | 'pesagem'
  | 'pesagem-manual'
  | 'sincronizacao'
  | 'relatorios'
  | 'relatorio-detalhado';

export interface Pesagem {
  id: string;
  peso: string;
  tipo: string;
  data: string;
  hora: string;
}