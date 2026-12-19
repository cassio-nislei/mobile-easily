/**
 * Sincronização: envio do outbox mobile, atualização local e limpeza de dados.
 *
 * O envio mobile é separado do upload legado do backend: o botão drena o
 * outbox para `/api/mobile-sync/events`, que só confirma sucesso após o COMMIT
 * no Firebird ou após reconciliar uma linha já gravada.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import type { Screen } from '../types';
import { syncApi } from '../api/syncApi';
import { useSync } from '../hooks/useSync';
import { emTransacao, resetDatabase, run } from '../db/database';
import { carregarConfigServidor, restaurarConfiguracoes, snapshotConfiguracoes } from '../db/repositorios/configuracoes';
import { flushQueue, getPendingCount, getQueueSummary } from '../utils/offlineQueue';
import { useApp } from '../context/AppContext';
import Icone from './Icone';

interface SincronizacaoScreenProps {
  mudarTela: (tela: Screen) => void;
}

type ResultadoEnvio = { success: number; failed: number } | null;

const SincronizacaoScreen: React.FC<SincronizacaoScreenProps> = ({ mudarTela }) => {
  const { recarregarBanco } = useApp();
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [statusAutoSync, setStatusAutoSync] = useState<string>('');
  const [pendentes, setPendentes] = useState<number | null>(null);
  const [resumoOutbox, setResumoOutbox] = useState<{
    pendentes: number;
    rejeitados: number;
    conflitos: number;
    aceitos: number;
  } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [resultadoEnvio, setResultadoEnvio] = useState<ResultadoEnvio>(null);

  const baixar = useSync({
    tipo: 'download',
    aoSucesso: () => recarregarBanco(),
    aoErro: setErroGeral,
  });

  const atualizarPendentes = useCallback(() => {
    getPendingCount().then(setPendentes).catch(() => setPendentes(null));
    getQueueSummary().then(setResumoOutbox).catch(() => setResumoOutbox(null));
  }, []);

  useEffect(() => {
    const config = carregarConfigServidor();
    setStatusAutoSync(
      config.sincronizacaoAuto
        ? `Ativo neste aparelho — ${config.sincronizacaoIntervalo}`
        : 'Desativado neste aparelho',
    );
    atualizarPendentes();
  }, [atualizarPendentes]);

  const enviar = async () => {
    if (enviando) return;
    setErroGeral(null);
    setResultadoEnvio(null);
    setEnviando(true);
    try {
      const resultado = await flushQueue();
      setResultadoEnvio(resultado);
      atualizarPendentes();
      if (resultado.success === 0 && resultado.failed === 0) {
        setErroGeral('Nenhuma operação pendente para enviar. Faça uma pesagem para criar um item no outbox.');
      } else if (resultado.failed > 0 && resultado.success === 0) {
        setErroGeral('Nenhuma operação foi confirmada pelo servidor. Os itens permanecem no outbox para retry.');
      }
    } catch (erro) {
      setErroGeral(erro instanceof Error ? erro.message : String(erro));
    } finally {
      setEnviando(false);
    }
  };

  const limparDados = () => {
    void getPendingCount()
      .then((total) => {
        setPendentes(total);
        if (total > 0) {
          Alert.alert(
            'Sincronização pendente',
            `Há ${total} operação(ões) local(is) ainda não confirmada(s) no Firebird. Resolva rejeições/conflitos ou confirme-as antes de limpar os dados.`,
          );
          return;
        }

        Alert.alert('Confirmar', 'Tem certeza? Isso apagará todos os dados locais.', [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Apagar',
            style: 'destructive',
            onPress: async () => {
              try {
                // REGRA: nenhuma configuração muda no "Limpar Tudo" — IP do
                // servidor, balança e gerais só mudam nas telas de config.
                const configuracoesSalvas = snapshotConfiguracoes();
                await resetDatabase();
                emTransacao(() => {
                  run('DELETE FROM C000057');
                  run('DELETE FROM C000056');
                  run('DELETE FROM C000007');
                  run('DELETE FROM C000025');
                  run('DELETE FROM C000100'); // Estoque atual do último sincronismo
                  run('DELETE FROM EMBARQUE'); // Saídas de quartos (movimentos de estoque)
                  run('DELETE FROM EMBARQUECX'); // Saídas de miúdos (movimentos de estoque)
                  run('DELETE FROM DESOSSA'); // Entradas de desossa (produção)
                  run('DELETE FROM MIUDOS'); // Entradas de miúdos (produção)
                });
                restaurarConfiguracoes(configuracoesSalvas);
                recarregarBanco();
                setPendentes(0);
                Alert.alert(
                  'Dados locais limpos com sucesso.',
                  'As configurações do app (servidor/IP, balança e gerais) foram preservadas.',
                );
              } catch (erro) {
                Alert.alert(
                  'Falha ao limpar',
                  erro instanceof Error ? erro.message : String(erro),
                );
              }
            },
          },
        ]);
      })
      .catch(() => Alert.alert('Falha ao verificar a fila', 'Não foi possível confirmar o estado do outbox.'));
  };

  const resultadoDownload = baixar.estado.resultado as
    | { pedidos?: number; itens?: number; clientes?: number; produtos?: number; estoque?: number }
    | undefined;

  return (
    <View className="flex-1 px-4">
      <View className="flex flex-row items-center mb-6">
        <Pressable onPress={() => mudarTela('home')} className="mr-4 p-1" hitSlop={8}>
          <Icone nome="arrow-left" tamanho={22} cor="#4b5563" />
        </Pressable>
        <Text className="text-lg font-bold text-gray-800">SINCRONIZAÇÃO</Text>
      </View>

      <ScrollView className="flex-1" contentContainerClassName="pb-6" showsVerticalScrollIndicator={false}>
        {statusAutoSync !== '' && (
          <View className="bg-white border border-gray-300 rounded-md p-3 mb-4">
            <Text className="text-xs text-gray-600">
              <Icone nome="cogs" tamanho={12} cor="#4b5563" /> Auto-sync local: {statusAutoSync}
            </Text>
          </View>
        )}

        {erroGeral && (
          <View className="bg-red-50 border border-red-300 rounded-md p-3 mb-4">
            <Text className="text-xs text-red-700">
              <Icone nome="exclamation-triangle" tamanho={12} cor="#dc2626" /> {erroGeral}
            </Text>
          </View>
        )}

        <View className="bg-white border border-gray-300 rounded-md p-4 mb-4 relative overflow-hidden">
          <View
            className={`absolute top-0 left-0 h-1 ${enviando ? 'bg-blue-500' : 'bg-green-500'}`}
            style={{ width: enviando ? '70%' : resultadoEnvio ? '100%' : '0%' }}
          />
          <Text className="font-bold text-sm text-gray-800 mb-1">
            <Icone nome="cloud-upload-alt" tamanho={14} cor="#3b82f6" /> Enviar outbox para Servidor
          </Text>
          <Text className="text-xs text-gray-500 mb-3">
            Só libera o item após confirmação do COMMIT no ERP/Firebird. Pendentes, rejeições e conflitos permanecem no outbox para acompanhamento.
          </Text>
          <Pressable
            onPress={enviar}
            disabled={enviando}
            className={`w-full py-2 rounded ${enviando ? 'bg-gray-400' : 'bg-[#1F3B56] active:bg-gray-800'}`}
          >
            <Text className="text-white text-xs font-bold text-center uppercase">
              {enviando ? 'Enviando...' : 'Enviar pendentes'}
            </Text>
          </Pressable>
          <Text className="text-xs text-gray-600 mt-2">
            Pendentes de confirmação Firebird: {pendentes === null ? '—' : pendentes}
          </Text>
          {resumoOutbox != null && (
            <Text className="text-xs text-gray-500 mt-1">
              Rejeitadas: {resumoOutbox.rejeitados} · conflitos: {resumoOutbox.conflitos} · confirmadas: {resumoOutbox.aceitos}
            </Text>
          )}
          {resultadoEnvio != null && (
            <Text className="text-xs text-green-600 mt-2">
              <Icone nome="check-circle" tamanho={12} cor="#16a34a" />
              Confirmadas no Firebird: {resultadoEnvio.success} · pendentes/rejeitadas: {resultadoEnvio.failed}
            </Text>
          )}
        </View>

        <View className="bg-white border border-gray-300 rounded-md p-4 mb-4 relative overflow-hidden">
          <View
            className="absolute top-0 left-0 h-1 bg-green-500"
            style={{ width: baixar.estado.progresso as `${number}%` }}
          />
          <Text className="font-bold text-sm text-gray-800 mb-1">
            <Icone nome="cloud-download-alt" tamanho={14} cor="#22c55e" /> Atualizar Base Local
          </Text>
          <Text className="text-xs text-gray-500 mb-3">
            Baixa novos pedidos, itens, clientes, produtos e estoque do servidor (delta sync).
          </Text>
          <Pressable
            onPress={baixar.executar}
            disabled={baixar.isDisabled}
            className={baixar.classesBotao()}
          >
            <Text className="text-xs font-bold text-center uppercase">{baixar.rotulo()}</Text>
          </Pressable>
          {resultadoDownload != null && (
            <Text className="text-xs text-green-600 mt-2">
              <Icone nome="check-circle" tamanho={12} cor="#16a34a" />
              {resultadoDownload.pedidos} pedidos + {resultadoDownload.itens} itens + {resultadoDownload.clientes} clientes + {resultadoDownload.produtos} produtos + {resultadoDownload.estoque} estoques
            </Text>
          )}
        </View>

        <View className="bg-white border border-gray-300 rounded-md p-4 mb-4">
          <Text className="font-bold text-sm text-red-600 mb-1">
            <Icone nome="trash-alt" tamanho={14} cor="#dc2626" /> Limpar Dados do App
          </Text>
          <Text className="text-xs text-gray-500 mb-3">
            Apaga os registros locais somente quando não houver operações sem confirmação no Firebird, rejeitadas ou em conflito. Nenhuma configuração é alterada (servidor/IP, balança e gerais) — só mudam manualmente nas telas de configuração. A configuração do servidor (IP do backend) não é alterada — só muda manualmente em Config. Servidor.
          </Text>
          <Pressable
            onPress={limparDados}
            className="w-full border border-red-600 active:bg-red-50 py-2 rounded"
          >
            <Text className="text-red-600 text-xs font-bold uppercase text-center">Limpar Tudo</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
};

export default SincronizacaoScreen;
