/**
 * Contexto global do aplicativo.
 *
 * Porta RN: o estado que vivia no App.tsx do protótipo web (status do banco,
 * modo de operação da balança/scanner, filtro do pedido selecionado) muda de
 * `useState` local para Context, porque cada tela agora vive na própria rota
 * do React Navigation e precisa ler/escrever esses valores sem passá-los
 * manualmente pela árvore.
 *
 * O contrato funcional é o mesmo do web:
 * - `aplicarFiltro(codigo)` = o que o App.tsx fazia em iniciarPesagem() e no
 *   `mudarTela('relatorio-detalhado', codigo)`;
 * - `tentarNovamente()` substitui o `window.location.reload()` do gate de
 *   erro (não existe reload em RN — basta reexecutar a inicialização).
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { initDatabase } from '../db/database';
import { carregarConfigGeral, carregarConfigServidor } from '../db/repositorios/configuracoes';
import type { TabelaLancamento } from '../db/repositorios/configuracoes';
import { flushQueue, startOfflineQueueListener } from '../utils/offlineQueue';
import { buscarFiltroPesagem } from '../db/repositorios/pedidosView';

export type StatusBanco = 'iniciando' | 'pronto' | 'erro';

interface AppContexto {
  /** Status da inicialização do SQLite embarcado */
  statusBanco: StatusBanco;
  /** Mensagem quando statusBanco === 'erro' */
  erroBanco: string | null;
  /** Bump a cada init — sinaliza às telas para recarregar dados do banco */
  versaoBanco: number;
  /** Força as telas a recarregarem os dados do banco (ex.: após limpar tudo) */
  recarregarBanco: () => void;

  /** Modo de operação salvo nas Config. Gerais (direcionamento de pesagem) */
  autoBalanca: boolean;
  autoScanner: boolean;
  setAutoBalanca: (valor: boolean) => void;
  setAutoScanner: (valor: boolean) => void;

  /** Tabela de lançamento de produção salva nas Config. Gerais */
  tabelaLancamento: TabelaLancamento;
  setTabelaLancamento: (valor: TabelaLancamento) => void;

  /** Filtro do pedido selecionado na lista (codigo, codcliente, data do C000056) */
  codigoFiltro: string | null;
  codClienteFiltro: string | null;
  dataFiltro: string | null;

  /** Aplica o filtro de pesagem a partir do código do pedido (idêntico ao web). */
  aplicarFiltro: (codigo: string) => void;
  /** Refaz a inicialização do banco (botão "Tentar Novamente" do gate). */
  tentarNovamente: () => void;
}

const Contexto = createContext<AppContexto | null>(null);

function intervaloSincronizacaoMs(rotulo: string): number {
  const minutos = Number(rotulo.match(/\d+/)?.[0] ?? 15);
  return Math.max(1, minutos) * 60_000;
}

/** Inicializa o SQLite embarcado e restaura o modo de operação salvo. */
const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [statusBanco, setStatusBanco] = useState<StatusBanco>('iniciando');
  const [erroBanco, setErroBanco] = useState<string | null>(null);
  const [versaoBanco, setVersaoBanco] = useState(0);

  // Estado de automação compartilhado entre Config. Gerais e Home
  const [autoBalanca, setAutoBalanca] = useState(true);
  const [autoScanner, setAutoScanner] = useState(true);

  // Tabela de lançamento de produção (desossa/miúdos) escolhida em Config. Gerais
  const [tabelaLancamento, setTabelaLancamento] = useState<TabelaLancamento>('desossa');

  // Filtro do pedido selecionado na lista (codigo, codcliente, data do C000056)
  const [codigoFiltro, setCodigoFiltro] = useState<string | null>(null);
  const [codClienteFiltro, setCodClienteFiltro] = useState<string | null>(null);
  const [dataFiltro, setDataFiltro] = useState<string | null>(null);

  // initDatabase() é idempotente (guarda interna de instância/promessa), então
  // tanto o mount do StrictMode quanto o "Tentar Novamente" são seguros.
  const inicializarBanco = useCallback(() => {
    setStatusBanco('iniciando');
    setErroBanco(null);
    initDatabase()
      .then(() => {
        // Restaura o modo de operação salvo nas Config. Gerais
        const geral = carregarConfigGeral();
        setAutoBalanca(geral.autoBalanca);
        setAutoScanner(geral.autoScanner);
        setTabelaLancamento(geral.tabelaLancamento);
        setStatusBanco('pronto');
        // Sinaliza às telas que o banco está pronto para recarregar os pedidos
        setVersaoBanco((v) => v + 1);
      })
      .catch((erro: unknown) => {
        setStatusBanco('erro');
        setErroBanco(erro instanceof Error ? erro.message : String(erro));
      });
  }, []);

  useEffect(() => {
    inicializarBanco();
  }, [inicializarBanco]);

  // O auto-sync mobile é local: reconexão e intervalo apenas drenam o
  // outbox deste aparelho. Não chama o scheduler global do backend.
  useEffect(() => {
    if (statusBanco !== 'pronto') return undefined;
    const servidor = carregarConfigServidor();
    if (!servidor.sincronizacaoAuto) return undefined;

    const cancelarListener = startOfflineQueueListener();
    const timer = setInterval(() => {
      flushQueue().catch(() => {});
    }, intervaloSincronizacaoMs(servidor.sincronizacaoIntervalo));
    void flushQueue().catch(() => {});

    return () => {
      cancelarListener();
      clearInterval(timer);
    };
  }, [statusBanco, versaoBanco]);

  const aplicarFiltro = useCallback((codigo: string) => {
    const filtro = buscarFiltroPesagem(codigo);
    setCodigoFiltro(codigo);
    setCodClienteFiltro(filtro?.CODCLIENTE ?? null);
    setDataFiltro(filtro?.DATA ?? null);
  }, []);

  const tentarNovamente = useCallback(() => {
    inicializarBanco();
  }, [inicializarBanco]);

  // No web, "Limpar Tudo" era no-op; aqui reseta o banco de fato (SincronizacaoScreen)
  const recarregarBanco = useCallback(() => {
    setVersaoBanco((v) => v + 1);
  }, []);

  const valor: AppContexto = {
    statusBanco,
    erroBanco,
    versaoBanco,
    recarregarBanco,
    autoBalanca,
    autoScanner,
    setAutoBalanca,
    setAutoScanner,
    tabelaLancamento,
    setTabelaLancamento,
    codigoFiltro,
    codClienteFiltro,
    dataFiltro,
    aplicarFiltro,
    tentarNovamente,
  };

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
};

export default AppProvider;

export function useApp(): AppContexto {
  const contexto = useContext(Contexto);
  if (!contexto) {
    throw new Error('useApp precisa estar dentro de <AppProvider>');
  }
  return contexto;
}
