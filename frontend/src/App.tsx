import React, { useEffect, useState } from 'react';
import Layout from './components/Layout';
import HomeScreen from './components/HomeScreen';
import ConfigGeralScreen from './components/ConfigGeralScreen';
import ConfigBalancaScreen from './components/ConfigBalancaScreen';
import ConfigServidorScreen from './components/ConfigServidorScreen';
import PesagemScreen from './components/PesagemScreen';
import PesagemManualScreen from './components/PesagemManualScreen';
import SincronizacaoScreen from './components/SincronizacaoScreen';
import RelatoriosScreen from './components/RelatoriosScreen';
import RelatorioDetalhadoScreen from './components/RelatorioDetalhadoScreen';
import { initDatabase } from './db/database';
import { carregarConfigGeral } from './db/repositorios/configuracoes';
import type { TabelaLancamento } from './db/repositorios/configuracoes';
import { buscarFiltroPesagem } from './db/repositorios/pedidosView';
import { startOfflineQueueListener } from './utils/offlineQueue';
import { Screen } from './types';

type StatusBanco = 'iniciando' | 'pronto' | 'erro';

const App: React.FC = () => {
  const [currentScreen, setCurrentScreen] = useState<Screen>('home');
  const [statusBanco, setStatusBanco] = useState<StatusBanco>('iniciando');
  const [erroBanco, setErroBanco] = useState<string | null>(null);
  const [versaoBanco, setVersaoBanco] = useState(0);

  // Estado de automacao compartilhado entre Config. Gerais e Home (direcionamento de pesagem)
  const [autoBalanca, setAutoBalanca] = useState(true);
  const [autoScanner, setAutoScanner] = useState(true);

  // Tabela de lancamento de producao (desossa/miudos) escolhida em Config. Gerais
  const [tabelaLancamento, setTabelaLancamento] = useState<TabelaLancamento>('desossa');

  // Filtro do pedido selecionado na lista (codigo, codcliente, data do C000056)
  const [codigoFiltro, setCodigoFiltro] = useState<string | null>(null);
  const [codClienteFiltro, setCodClienteFiltro] = useState<string | null>(null);
  const [dataFiltro, setDataFiltro] = useState<string | null>(null);

  const iniciarPesagem = (codigo: string) => {
    const filtro = buscarFiltroPesagem(codigo);
    if (!codigo) return;
    setCodigoFiltro(codigo);
    setCodClienteFiltro(filtro?.CODCLIENTE ?? null);
    setDataFiltro(filtro?.DATA ?? null);
    setCurrentScreen('pesagem');
  };

  // Inicializa o SQLite embarcado antes de liberar as telas
  useEffect(() => {
    let cancelado = false;
    // Escoa o outbox de sincronização ao iniciar e ao reconectar
    const pararListenerOutbox = startOfflineQueueListener();
    initDatabase()
      .then(() => {
        // Restaura o modo de operacao salvo nas Config. Gerais
        const geral = carregarConfigGeral();
        if (cancelado) return;
        setAutoBalanca(geral.autoBalanca);
        setAutoScanner(geral.autoScanner);
        setTabelaLancamento(geral.tabelaLancamento);
        setStatusBanco('pronto');
        // Sinaliza ao HomeScreen que o banco esta pronto para recarregar os pedidos
        setVersaoBanco((v) => v + 1);
      })
      .catch((erro: unknown) => {
        if (cancelado) return;
        setStatusBanco('erro');
        setErroBanco(erro instanceof Error ? erro.message : String(erro));
      });
    return () => {
      cancelado = true;
      pararListenerOutbox();
    };
  }, []);

  const mudarTela = (tela: Screen, codigoPedido?: string) => {
    if (tela === 'relatorio-detalhado' && codigoPedido) {
      const filtro = buscarFiltroPesagem(codigoPedido);
      setCodigoFiltro(codigoPedido);
      setCodClienteFiltro(filtro?.CODCLIENTE ?? null);
      setDataFiltro(filtro?.DATA ?? null);
    }
    setCurrentScreen(tela);
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case 'home':
        return (
          <HomeScreen
            mudarTela={mudarTela}
            iniciarPesagem={iniciarPesagem}
            autoBalanca={autoBalanca}
            autoScanner={autoScanner}
            versaoBanco={versaoBanco}
          />
        );
      case 'configuracao':
        return (
          <ConfigGeralScreen
            mudarTela={mudarTela}
            autoBalanca={autoBalanca}
            autoScanner={autoScanner}
            onAutoBalancaChange={setAutoBalanca}
            onAutoScannerChange={setAutoScanner}
            tabelaLancamento={tabelaLancamento}
            onTabelaLancamentoChange={setTabelaLancamento}
          />
        );
      case 'config-balanca':
        return <ConfigBalancaScreen mudarTela={mudarTela} />;
      case 'config-servidor':
        return <ConfigServidorScreen mudarTela={mudarTela} />;
      case 'pesagem':
        return (
          <PesagemScreen
            mudarTela={mudarTela}
            autoScanner={autoScanner}
            codigoFiltro={codigoFiltro}
            codClienteFiltro={codClienteFiltro}
            dataFiltro={dataFiltro}
          />
        );
      case 'pesagem-manual':
        return (
          <PesagemManualScreen
            mudarTela={mudarTela}
            codigoFiltro={codigoFiltro}
            codClienteFiltro={codClienteFiltro}
            dataFiltro={dataFiltro}
          />
        );
      case 'sincronizacao':
        return <SincronizacaoScreen mudarTela={mudarTela} />;
      case 'relatorios':
        return <RelatoriosScreen mudarTela={mudarTela} />;
      case 'relatorio-detalhado':
        return <RelatorioDetalhadoScreen mudarTela={mudarTela} codigoPedido={codigoFiltro ?? ''} />;
      default:
        return (
          <HomeScreen
            mudarTela={mudarTela}
            iniciarPesagem={iniciarPesagem}
            autoBalanca={autoBalanca}
            autoScanner={autoScanner}
            versaoBanco={versaoBanco}
          />
        );
    }
  };

  // Enquanto o banco inicializa (ou falha), mostra uma tela dedicada
  if (statusBanco !== 'pronto') {
    return (
      <Layout>
        <div className="px-4 pt-32 flex flex-col items-center justify-center text-center">
          {statusBanco === 'iniciando' ? (
            <>
              <i className="fas fa-database text-4xl text-[#1F3B56] mb-6"></i>
              <i className="fas fa-spinner fa-spin text-2xl text-[#6A8296] mb-6"></i>
              <p className="text-sm font-bold text-gray-700">Iniciando banco de dados local...</p>
              <p className="text-xs text-gray-500 mt-1">SQLite embarcado (WebAssembly)</p>
            </>
          ) : (
            <>
              <i className="fas fa-exclamation-triangle text-4xl text-red-600 mb-6"></i>
              <p className="text-sm font-bold text-gray-700 mb-2">Falha ao iniciar o banco de dados</p>
              <p className="text-xs text-gray-500 mb-4">{erroBanco}</p>
              <button
                onClick={() => window.location.reload()}
                className="bg-[#1F3B56] hover:bg-gray-800 transition text-white font-bold py-3 px-6 rounded-md uppercase text-sm"
              >
                Tentar Novamente
              </button>
            </>
          )}
        </div>
      </Layout>
    );
  }

  return <Layout>{renderScreen()}</Layout>;
};

export default App;
