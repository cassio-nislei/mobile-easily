/**
 * Navegação do aplicativo — reproduz o renderScreen() do App.tsx web.
 *
 * Cada rota é um wrapper fino que injeta nas telas as MESMAS props que o
 * web passava: `mudarTela` (shim do useMudarTela) + estado vindo do
 * AppContext (modo de operação, filtro do pedido, versão do banco). O
 * `iniciarPesagem` do Home é o par do App.tsx web: aplica o filtro via
 * contexto e navega para a rota de pesagem.
 */

import React from 'react';
import { NavigationContainer, useNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import ConfigBalancaScreen from '../components/ConfigBalancaScreen';
import ConfigGeralScreen from '../components/ConfigGeralScreen';
import ConfigServidorScreen from '../components/ConfigServidorScreen';
import HomeScreen from '../components/HomeScreen';
import Layout from '../components/Layout';
import PesagemManualScreen from '../components/PesagemManualScreen';
import PesagemScreen from '../components/PesagemScreen';
import LancamentoDesossaMiudosScreen from '../components/LancamentoDesossaMiudosScreen';
import RelatoriosScreen from '../components/RelatoriosScreen';
import RelatorioDetalhadoScreen from '../components/RelatorioDetalhadoScreen';
import RelatorioProducaoScreen from '../components/RelatorioProducaoScreen';
import RelatorioEstoqueScreen from '../components/RelatorioEstoqueScreen';
import SincronizacaoScreen from '../components/SincronizacaoScreen';
import { useApp } from '../context/AppContext';
import { useMudarTela } from './useMudarTela';
import type { ParamList } from './rotas';

const Stack = createNativeStackNavigator<ParamList>();

type NavegacaoStack = NativeStackNavigationProp<ParamList>;

function TelaHome() {
  const mudarTela = useMudarTela();
  const { autoBalanca, autoScanner, versaoBanco, aplicarFiltro } = useApp();
  const navigation = useNavigation<NavegacaoStack>();

  const iniciarPesagem = (codigo: string) => {
    if (!codigo) return;
    aplicarFiltro(codigo);
    navigation.navigate('pesagem');
  };

  return (
    <Layout>
      <HomeScreen
        mudarTela={mudarTela}
        iniciarPesagem={iniciarPesagem}
        autoBalanca={autoBalanca}
        autoScanner={autoScanner}
        versaoBanco={versaoBanco}
      />
    </Layout>
  );
}

function TelaConfigGeral() {
  const mudarTela = useMudarTela();
  const {
    autoBalanca,
    autoScanner,
    setAutoBalanca,
    setAutoScanner,
    tabelaLancamento,
    setTabelaLancamento,
  } = useApp();
  return (
    <Layout>
      <ConfigGeralScreen
        mudarTela={mudarTela}
        autoBalanca={autoBalanca}
        autoScanner={autoScanner}
        onAutoBalancaChange={setAutoBalanca}
        onAutoScannerChange={setAutoScanner}
        tabelaLancamento={tabelaLancamento}
        onTabelaLancamentoChange={setTabelaLancamento}
      />
    </Layout>
  );
}

function TelaConfigBalanca() {
  const mudarTela = useMudarTela();
  return (
    <Layout>
      <ConfigBalancaScreen mudarTela={mudarTela} />
    </Layout>
  );
}

function TelaConfigServidor() {
  const mudarTela = useMudarTela();
  return (
    <Layout>
      <ConfigServidorScreen mudarTela={mudarTela} />
    </Layout>
  );
}

function TelaPesagem() {
  const mudarTela = useMudarTela();
  const { autoScanner, codigoFiltro, codClienteFiltro, dataFiltro } = useApp();
  return (
    <Layout>
      <PesagemScreen
        mudarTela={mudarTela}
        autoScanner={autoScanner}
        codigoFiltro={codigoFiltro}
        codClienteFiltro={codClienteFiltro}
        dataFiltro={dataFiltro}
      />
    </Layout>
  );
}

function TelaPesagemManual() {
  const mudarTela = useMudarTela();
  const { codigoFiltro, codClienteFiltro, dataFiltro } = useApp();
  return (
    <Layout>
      <PesagemManualScreen
        mudarTela={mudarTela}
        codigoFiltro={codigoFiltro}
        codClienteFiltro={codClienteFiltro}
        dataFiltro={dataFiltro}
      />
    </Layout>
  );
}

function TelaLancamentoDesossaMiudos() {
  const mudarTela = useMudarTela();
  const { codigoFiltro, codClienteFiltro, dataFiltro } = useApp();
  return (
    <Layout>
      <LancamentoDesossaMiudosScreen
        mudarTela={mudarTela}
        codigoFiltro={codigoFiltro}
        codClienteFiltro={codClienteFiltro}
        dataFiltro={dataFiltro}
      />
    </Layout>
  );
}

function TelaSincronizacao() {
  const mudarTela = useMudarTela();
  return (
    <Layout>
      <SincronizacaoScreen mudarTela={mudarTela} />
    </Layout>
  );
}

function TelaRelatorios() {
  const mudarTela = useMudarTela();
  return (
    <Layout>
      <RelatoriosScreen mudarTela={mudarTela} />
    </Layout>
  );
}

function TelaRelatorioDetalhado() {
  const mudarTela = useMudarTela();
  const { codigoFiltro } = useApp();
  return (
    <Layout>
      <RelatorioDetalhadoScreen mudarTela={mudarTela} codigoPedido={codigoFiltro ?? ''} />
    </Layout>
  );
}

function TelaRelatorioProducao() {
  const mudarTela = useMudarTela();
  return (
    <Layout>
      <RelatorioProducaoScreen mudarTela={mudarTela} />
    </Layout>
  );
}

function TelaRelatorioEstoque() {
  const mudarTela = useMudarTela();
  return (
    <Layout>
      <RelatorioEstoqueScreen mudarTela={mudarTela} />
    </Layout>
  );
}

export default function Navegacao() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="home" component={TelaHome} />
        <Stack.Screen name="configuracao" component={TelaConfigGeral} />
        <Stack.Screen name="config-balanca" component={TelaConfigBalanca} />
        <Stack.Screen name="config-servidor" component={TelaConfigServidor} />
        <Stack.Screen name="pesagem" component={TelaPesagem} />
        <Stack.Screen name="pesagem-manual" component={TelaPesagemManual} />
        <Stack.Screen name="lancamento-desossa-miudos" component={TelaLancamentoDesossaMiudos} />
        <Stack.Screen name="sincronizacao" component={TelaSincronizacao} />
        <Stack.Screen name="relatorios" component={TelaRelatorios} />
        <Stack.Screen name="relatorio-detalhado" component={TelaRelatorioDetalhado} />
        <Stack.Screen name="relatorio-producao" component={TelaRelatorioProducao} />
        <Stack.Screen name="relatorio-estoque" component={TelaRelatorioEstoque} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
