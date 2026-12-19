/**
 * Repositório de configurações do aplicativo.
 *
 * Modelo chave-valor na tabela `configuracoes` — natural para settings,
 * flexível para novos campos sem migration a cada mudança. Cada tela de
 * configuração tem uma fachada tipada (carregarX/salvarX) que agrupa as
 * chaves relacionadas e aplica os padrões do protótipo quando o banco
 * ainda não tem valor salvo.
 *
 * Booleans são persistidos como '1' / '0'.
 */

import { emTransacao, getAll, getOne, run } from '../database';

/** Tabela usada na tela de lançamento de produção (desossa ou miúdos). */
export type TabelaLancamento = 'desossa' | 'miudos';

/** Chaves de configuração usadas pelo app */
export const CHAVES = {
  // Config. Gerais
  autoBalanca: 'geral.auto_balanca',
  autoScanner: 'geral.auto_scanner',
  tamanhoCodigo: 'geral.tamanho_codigo',
  posicaoProduto: 'geral.posicao_produto',
  posicaoQtde: 'geral.posicao_qtde',
  tabelaLancamento: 'geral.tabela_lancamento',
  // Config. Balança — Bluetooth
  btAppMgr: 'balanca.bt_app_mgr',
  btLeitorBrinco: 'balanca.bt_leitor_brinco',
  btProtocoloBrinco: 'balanca.bt_protocolo_brinco',
  macBalanca: 'balanca.mac',
  // Config. Balança — Wi-Fi
  wifiModulo: 'balanca.wifi_modulo',
  wifiSsid: 'balanca.wifi_ssid',
  wifiSenha: 'balanca.wifi_senha',
  // Config. Balança — Parâmetros de pesagem
  divisao: 'balanca.divisao',
  filtroDigital: 'balanca.filtro_digital',
  filtroEstatistico: 'balanca.filtro_estatistico',
  pesagemAutomatica: 'balanca.pesagem_automatica',
  pesoMinimo: 'balanca.peso_minimo',
  tempoAvaliacao: 'balanca.tempo_avaliacao',
  // Config. Balança — Sistema e display
  tempoCongela: 'balanca.tempo_congela',
  autoDesliga: 'balanca.auto_desliga',
  // Config. Servidor
  servidorUrl: 'servidor.url',
  servidorToken: 'servidor.token',
  sincronizacaoAuto: 'servidor.sincronizacao_auto',
  sincronizacaoIntervalo: 'servidor.sincronizacao_intervalo',
} as const;

// ---------- Operações genéricas chave-valor ----------

/** Lê uma configuração textual, retornando o padrão se ainda não foi salva. */
export function obterValor(chave: string, padrao: string): string {
  const linha = getOne<{ valor: string | null }>(
    'SELECT valor FROM configuracoes WHERE chave = ?',
    [chave],
  );
  return linha?.valor ?? padrao;
}

/** Lê uma configuração booleana ('1'/'0'), retornando o padrão se ausente. */
export function obterBoolean(chave: string, padrao: boolean): boolean {
  return obterValor(chave, padrao ? '1' : '0') === '1';
}

/** Grava (ou atualiza) uma configuração. */
export function definirValor(chave: string, valor: string): void {
  run(
    `INSERT INTO configuracoes (chave, valor, atualizado_em)
     VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%S', 'now'))
     ON CONFLICT(chave) DO UPDATE SET
       valor = excluded.valor,
       atualizado_em = excluded.atualizado_em`,
    [chave, valor],
  );
}

// ---------- Protecao de configuracoes (Limpar Tudo) ----------

/** Linha da tabela `configuracoes` preservada pelo "Limpar Tudo" do app. */
export interface ConfiguracaoSalva {
  chave: string;
  valor: string | null;
}

/**
 * REGRA DE NEGOCIO: "Limpar Tudo" (SincronizacaoScreen) apaga apenas os
 * dados locais - TODAS as configuracoes (servidor/IP, balanca e gerais)
 * so mudam manualmente nas telas de configuracao. snapshotConfiguracoes()
 * captura a tabela inteira antes do reset; restaurarConfiguracoes()
 * devolve tudo apos o reset.
 */
export function snapshotConfiguracoes(): ConfiguracaoSalva[] {
  return getAll<ConfiguracaoSalva>('SELECT chave, valor FROM configuracoes');
}

/** Restaura um snapshot feito por snapshotConfiguracoes() apos o reset. */
export function restaurarConfiguracoes(dados: ConfiguracaoSalva[]): void {
  emTransacao(() => {
    for (const item of dados) {
      run(
        `INSERT INTO configuracoes (chave, valor, atualizado_em)
         VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%S', 'now'))
         ON CONFLICT(chave) DO UPDATE SET
           valor = excluded.valor,
           atualizado_em = excluded.atualizado_em`,
        [item.chave, item.valor],
      );
    }
  });
}

// ---------- Config. Gerais ----------

export interface ConfigGeralDados {
  autoBalanca: boolean;
  autoScanner: boolean;
  tamanhoCodigo: string;
  posicaoProduto: string;
  posicaoQtde: string;
  /** Tabela (desossa ou miudos) usada na tela de lançamento de produção. */
  tabelaLancamento: TabelaLancamento;
}

export const PADROES_GERAL: ConfigGeralDados = {
  autoBalanca: true,
  autoScanner: true,
  tamanhoCodigo: '13',
  posicaoProduto: '',
  posicaoQtde: '',
  tabelaLancamento: 'desossa',
};

/** Normaliza o valor salvo — qualquer coisa fora do par válido vira 'desossa'. */
export function normalizarTabelaLancamento(valor: string | null | undefined): TabelaLancamento {
  return valor === 'miudos' ? 'miudos' : 'desossa';
}

/** Tabela de lançamento de produção configurada (Config. Gerais). */
export function carregarTabelaLancamento(): TabelaLancamento {
  return normalizarTabelaLancamento(
    obterValor(CHAVES.tabelaLancamento, PADROES_GERAL.tabelaLancamento),
  );
}

/** Grava a tabela de lançamento de produção escolhida pelo usuário. */
export function salvarTabelaLancamento(tabela: TabelaLancamento): void {
  definirValor(CHAVES.tabelaLancamento, normalizarTabelaLancamento(tabela));
}

export function carregarConfigGeral(): ConfigGeralDados {
  return {
    autoBalanca: obterBoolean(CHAVES.autoBalanca, PADROES_GERAL.autoBalanca),
    autoScanner: obterBoolean(CHAVES.autoScanner, PADROES_GERAL.autoScanner),
    tamanhoCodigo: obterValor(CHAVES.tamanhoCodigo, PADROES_GERAL.tamanhoCodigo),
    posicaoProduto: obterValor(CHAVES.posicaoProduto, PADROES_GERAL.posicaoProduto),
    posicaoQtde: obterValor(CHAVES.posicaoQtde, PADROES_GERAL.posicaoQtde),
    tabelaLancamento: normalizarTabelaLancamento(
      obterValor(CHAVES.tabelaLancamento, PADROES_GERAL.tabelaLancamento),
    ),
  };
}

export function salvarConfigGeral(dados: ConfigGeralDados): void {
  emTransacao(() => {
    definirValor(CHAVES.autoBalanca, dados.autoBalanca ? '1' : '0');
    definirValor(CHAVES.autoScanner, dados.autoScanner ? '1' : '0');
    definirValor(CHAVES.tamanhoCodigo, dados.tamanhoCodigo);
    definirValor(CHAVES.posicaoProduto, dados.posicaoProduto);
    definirValor(CHAVES.posicaoQtde, dados.posicaoQtde);
    definirValor(
      CHAVES.tabelaLancamento,
      normalizarTabelaLancamento(dados.tabelaLancamento),
    );
  });
}

// ---------- Config. Balança ----------

export interface ConfigBalancaDados {
  btAppMgr: boolean;
  btLeitorBrinco: boolean;
  btProtocoloBrinco: string;
  macBalanca: string;
  wifiModulo: boolean;
  wifiSsid: string;
  wifiSenha: string;
  divisao: string;
  filtroDigital: string;
  filtroEstatistico: string;
  pesagemAutomatica: boolean;
  pesoMinimo: string;
  tempoAvaliacao: string;
  tempoCongela: string;
  autoDesliga: string;
}

export const PADROES_BALANCA: ConfigBalancaDados = {
  btAppMgr: true,
  btLeitorBrinco: true,
  btProtocoloBrinco: 'Prot 1 - AllFlex RS420',
  macBalanca: '00:1A:7D:DA:71:13',
  wifiModulo: false,
  wifiSsid: '',
  wifiSenha: '',
  divisao: '0,5 kg (0 a 499,5kg)',
  filtroDigital: '6 (Máximo)',
  filtroEstatistico: '20 Amostras',
  pesagemAutomatica: true,
  pesoMinimo: '60',
  tempoAvaliacao: '100 ms',
  tempoCongela: '60 Segundos',
  autoDesliga: '5 Minutos',
};

export function carregarConfigBalanca(): ConfigBalancaDados {
  return {
    btAppMgr: obterBoolean(CHAVES.btAppMgr, PADROES_BALANCA.btAppMgr),
    btLeitorBrinco: obterBoolean(CHAVES.btLeitorBrinco, PADROES_BALANCA.btLeitorBrinco),
    btProtocoloBrinco: obterValor(CHAVES.btProtocoloBrinco, PADROES_BALANCA.btProtocoloBrinco),
    macBalanca: obterValor(CHAVES.macBalanca, PADROES_BALANCA.macBalanca),
    wifiModulo: obterBoolean(CHAVES.wifiModulo, PADROES_BALANCA.wifiModulo),
    wifiSsid: obterValor(CHAVES.wifiSsid, PADROES_BALANCA.wifiSsid),
    wifiSenha: obterValor(CHAVES.wifiSenha, PADROES_BALANCA.wifiSenha),
    divisao: obterValor(CHAVES.divisao, PADROES_BALANCA.divisao),
    filtroDigital: obterValor(CHAVES.filtroDigital, PADROES_BALANCA.filtroDigital),
    filtroEstatistico: obterValor(CHAVES.filtroEstatistico, PADROES_BALANCA.filtroEstatistico),
    pesagemAutomatica: obterBoolean(CHAVES.pesagemAutomatica, PADROES_BALANCA.pesagemAutomatica),
    pesoMinimo: obterValor(CHAVES.pesoMinimo, PADROES_BALANCA.pesoMinimo),
    tempoAvaliacao: obterValor(CHAVES.tempoAvaliacao, PADROES_BALANCA.tempoAvaliacao),
    tempoCongela: obterValor(CHAVES.tempoCongela, PADROES_BALANCA.tempoCongela),
    autoDesliga: obterValor(CHAVES.autoDesliga, PADROES_BALANCA.autoDesliga),
  };
}

export function salvarConfigBalanca(dados: ConfigBalancaDados): void {
  emTransacao(() => {
    definirValor(CHAVES.btAppMgr, dados.btAppMgr ? '1' : '0');
    definirValor(CHAVES.btLeitorBrinco, dados.btLeitorBrinco ? '1' : '0');
    definirValor(CHAVES.btProtocoloBrinco, dados.btProtocoloBrinco);
    definirValor(CHAVES.macBalanca, dados.macBalanca);
    definirValor(CHAVES.wifiModulo, dados.wifiModulo ? '1' : '0');
    definirValor(CHAVES.wifiSsid, dados.wifiSsid);
    definirValor(CHAVES.wifiSenha, dados.wifiSenha);
    definirValor(CHAVES.divisao, dados.divisao);
    definirValor(CHAVES.filtroDigital, dados.filtroDigital);
    definirValor(CHAVES.filtroEstatistico, dados.filtroEstatistico);
    definirValor(CHAVES.pesagemAutomatica, dados.pesagemAutomatica ? '1' : '0');
    definirValor(CHAVES.pesoMinimo, dados.pesoMinimo);
    definirValor(CHAVES.tempoAvaliacao, dados.tempoAvaliacao);
    definirValor(CHAVES.tempoCongela, dados.tempoCongela);
    definirValor(CHAVES.autoDesliga, dados.autoDesliga);
  });
}

// ---------- Config. Servidor ----------

export interface ConfigServidorDados {
  url: string;
  token: string;
  sincronizacaoAuto: boolean;
  sincronizacaoIntervalo: string;
}

export const PADROES_SERVIDOR: ConfigServidorDados = {
  url: 'http://192.168.31.105:3002',
  token: '8cf84b6c4cb41334d74638558a2b2f05e17edb5630504d960163b58c359d311a',
  sincronizacaoAuto: true,
  sincronizacaoIntervalo: 'A cada 15 minutos',
};

export function carregarConfigServidor(): ConfigServidorDados {
  const urlSalva = obterValor(CHAVES.servidorUrl, PADROES_SERVIDOR.url);
  const tokenSalvo = obterValor(CHAVES.servidorToken, PADROES_SERVIDOR.token);
  const urlLegada = urlSalva === 'https://api.fazenda.com.br/v1';
  return {
    url: !urlSalva || urlLegada ? PADROES_SERVIDOR.url : urlSalva,
    token: tokenSalvo || PADROES_SERVIDOR.token,
    sincronizacaoAuto: obterBoolean(CHAVES.sincronizacaoAuto, PADROES_SERVIDOR.sincronizacaoAuto),
    sincronizacaoIntervalo: obterValor(CHAVES.sincronizacaoIntervalo, PADROES_SERVIDOR.sincronizacaoIntervalo),
  };
}

export function salvarConfigServidor(dados: ConfigServidorDados): void {
  emTransacao(() => {
    definirValor(CHAVES.servidorUrl, dados.url);
    definirValor(CHAVES.servidorToken, dados.token);
    definirValor(CHAVES.sincronizacaoAuto, dados.sincronizacaoAuto ? '1' : '0');
    definirValor(CHAVES.sincronizacaoIntervalo, dados.sincronizacaoIntervalo);
  });
}
