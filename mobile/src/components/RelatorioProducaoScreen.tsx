/**
 * Relatório de Produção: entradas de desossa e miúdos de um dia.
 *
 * O relatório mostra, para cada grupo (DESOSSA e MIÚDOS):
 * 1. as ENTRADAS — uma linha por lançamento (código do produto, nome,
 *    qtde de peças, qtde de caixas e peso em kg), ordenadas de forma
 *    crescente pelo código do produto;
 * 2. os TOTAIS POR PRODUTO — o consolidado de cada código;
 * 3. o TOTAL GERAL do grupo.
 * No fim da tela vem o TOTAL GERAL (desossa + miúdos) do dia.
 *
 * Fonte dos dados (offline-first):
 * - Banco local do aparelho (SQLite): lançamentos deste aparelho, inclusive
 *   os que ainda estão pendentes de sincronismo;
 * - Servidor (quando online): lançamentos de outros aparelhos — entra no
 *   relatório sem duplicar o que já está no banco local (identidade =
 *   GTINFRIGO da etiqueta).
 *
 * O filtro de data (DD/MM/AAAA) troca o dia exibido; os atalhos Hoje/Ontem/
 * Anteontem evitam digitar.
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { Screen } from '../types';
import {
  montarResumoProducao,
  type DetalheProducao,
  type LinhaProducao,
  type ResumoTabelaProducao,
  type TabelaProducao,
} from '../db/repositorios/desossaMiudos';
import { buscarProdutoPorCodigoNormalizado } from '../db/repositorios/produtos';
import { listDesossa, listMiudos } from '../api/dataApi';
import {
  deslocarDataISO,
  formatarDataISO,
  obterDataLocalISO,
  textoParaDataISO,
} from '../utils/datasProducao';
import { useBattery } from '../hooks/useBattery';
import Icone from './Icone';

interface RelatorioProducaoScreenProps {
  mudarTela: (tela: Screen) => void;
}

/** Rótulo exibido no cabeçalho de cada grupo. */
const ROTULO_GRUPO: Record<TabelaProducao, string> = {
  desossa: 'DESOSSA',
  miudos: 'MIÚDOS',
};

const formatarInteiro = (valor: number): string => String(Math.round(valor || 0));

const formatarPeso = (valor: number): string => (valor || 0).toFixed(2).replace('.', ',');

/** Lê um campo de uma linha da API aceitando UPPERCASE (backend) e camelCase. */
function valorDaLinha(linha: Record<string, unknown>, ...chaves: string[]): unknown {
  for (const chave of chaves) {
    const direto = linha[chave];
    if (direto !== undefined && direto !== null) return direto;
    const minuscula = chave.charAt(0).toLowerCase() + chave.slice(1);
    const indireto = linha[minuscula];
    if (indireto !== undefined && indireto !== null) return indireto;
  }
  return undefined;
}

/**
 * Converte uma linha crua da API em um detalhe de produção, resolvendo o
 * nome do produto no espelho local (C000025). Devolve null quando a linha
 * não tem código de produto (não é um lançamento de produção válido).
 */
function detalheDaApi(linha: Record<string, unknown>): DetalheProducao | null {
  const codigoBruto = String(valorDaLinha(linha, 'CODIGOPRODUTO') ?? '').trim();
  if (!codigoBruto) return null;

  const produto = buscarProdutoPorCodigoNormalizado(codigoBruto);

  return {
    codigo: Number(valorDaLinha(linha, 'CODIGO') ?? 0),
    codigoProduto: produto?.CODIGO ?? codigoBruto,
    nomeProduto: produto?.PRODUTO ?? '',
    hora: String(valorDaLinha(linha, 'HORA') ?? ''),
    gtinFrigo: String(valorDaLinha(linha, 'GTINFRIGO') ?? ''),
    qtdePc: Number(valorDaLinha(linha, 'QTDEPC') ?? 0),
    qtdeCx: Number(valorDaLinha(linha, 'QTDECX') ?? 0),
    qtdeKg: Number(valorDaLinha(linha, 'QTDEKG') ?? 0),
  };
}

const RelatorioProducaoScreen: React.FC<RelatorioProducaoScreenProps> = ({ mudarTela }) => {
  const { rotulo: rotuloBateria } = useBattery();

  const [dataAplicada, setDataAplicada] = useState<string>(() => obterDataLocalISO());
  const [textoData, setTextoData] = useState<string>(() => formatarDataISO(obterDataLocalISO()));
  const [erroData, setErroData] = useState<string | null>(null);

  const [resumos, setResumos] = useState<ResumoTabelaProducao[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [servidorOffline, setServidorOffline] = useState(false);

  /**
   * Carrega o relatório do dia: banco local primeiro (resposta imediata e
   * funciona offline) e, se houver rede, completa com os lançamentos do
   * servidor (sem duplicar os que já estão no banco local).
   */
  const carregar = useCallback(async (dataISO: string) => {
    setCarregando(true);
    setResumos(montarResumoProducao(dataISO));
    setCarregando(false);

    try {
      const [doDesossa, doMiudos] = await Promise.all([
        listDesossa({ dtinicio: dataISO, dtfim: dataISO, limit: 500 }),
        listMiudos({ dtinicio: dataISO, dtfim: dataISO, limit: 500 }),
      ]);
      setResumos(
        montarResumoProducao(dataISO, {
          desossa: (doDesossa.data ?? []).map((linha) =>
            detalheDaApi(linha as unknown as Record<string, unknown>),
          ).filter((linha): linha is DetalheProducao => linha !== null),
          miudos: (doMiudos.data ?? []).map((linha) =>
            detalheDaApi(linha as unknown as Record<string, unknown>),
          ).filter((linha): linha is DetalheProducao => linha !== null),
        }),
      );
      setServidorOffline(false);
    } catch {
      // Sem servidor (offline ou erro): o relatório local permanece.
      setServidorOffline(true);
    }
  }, []);

  // Recarrega ao voltar para a tela (o usuário pode ter lançado entradas).
  useFocusEffect(
    useCallback(() => {
      let cancelado = false;
      // Agendado para nunca atualizar o estado durante a renderização.
      Promise.resolve().then(() => {
        if (!cancelado) void carregar(dataAplicada);
      });
      return () => {
        cancelado = true;
      };
    }, [carregar, dataAplicada]),
  );

  // Mantém o texto do filtro em sincronia com o dia aplicado (atalhos).
  useEffect(() => {
    setTextoData(formatarDataISO(dataAplicada));
    setErroData(null);
  }, [dataAplicada]);

  const aplicarData = () => {
    const iso = textoParaDataISO(textoData);
    if (!iso) {
      setErroData('Data inválida — use o formato DD/MM/AAAA');
      return;
    }
    setErroData(null);
    setDataAplicada(iso);
  };

  const atalhoData = (dias: number) => {
    const iso = deslocarDataISO(obterDataLocalISO(), dias);
    setErroData(null);
    setTextoData(formatarDataISO(iso));
    setDataAplicada(iso);
  };

  /** Total geral da tela: desossa + miúdos do dia. */
  const totalGeralTela = useMemo<LinhaProducao>(
    () =>
      resumos.reduce<LinhaProducao>(
        (total, resumo) => ({
          codigoProduto: '',
          nomeProduto: '',
          qtdePc: total.qtdePc + resumo.totalGeral.qtdePc,
          qtdeCx: total.qtdeCx + resumo.totalGeral.qtdeCx,
          qtdeKg: total.qtdeKg + resumo.totalGeral.qtdeKg,
        }),
        { codigoProduto: '', nomeProduto: '', qtdePc: 0, qtdeCx: 0, qtdeKg: 0 },
      ),
    [resumos],
  );

  const totalEntradas = useMemo(
    () => resumos.reduce((soma, resumo) => soma + resumo.detalhes.length, 0),
    [resumos],
  );

  return (
    <View className="flex-1 px-4 flex flex-col">
      <View className="flex flex-row items-center justify-between mb-3 shrink-0">
        <View className="flex flex-row items-center">
          <Pressable onPress={() => mudarTela('home')} className="mr-3 p-1" hitSlop={8}>
            <Icone nome="arrow-left" tamanho={18} cor="#4b5563" />
          </Pressable>
          <Text className="text-sm font-bold text-gray-800">RELATÓRIO DE PRODUÇÃO</Text>
        </View>
        <Text className="text-xs text-gray-500">
          <Icone nome="battery-full" tamanho={12} cor="#6b7280" /> {rotuloBateria}
        </Text>
      </View>

      {/* Filtro de data */}
      <View className="bg-white border border-gray-300 rounded-md p-3 mb-3 shrink-0">
        <View className="flex-row items-center justify-between mb-2">
          <Text className="text-xs font-bold text-gray-700">Data do relatório</Text>
          <Text className="text-[10px] text-gray-500">
            {totalEntradas} entrada(s) · {formatarDataISO(dataAplicada)}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <TextInput
            value={textoData}
            onChangeText={(valor) => {
              setTextoData(valor.replace(/[^0-9/]/g, ''));
              setErroData(null);
            }}
            onSubmitEditing={aplicarData}
            placeholder="DD/MM/AAAA"
            placeholderTextColor="#9ca3af"
            keyboardType="numbers-and-punctuation"
            className="flex-1 border border-gray-300 rounded p-2 text-sm bg-white text-gray-900"
          />
          <Pressable
            onPress={aplicarData}
            className="bg-[#1F3B56] active:bg-gray-800 px-4 py-2 rounded-md"
          >
            <Text className="text-white text-[10px] font-bold uppercase">Filtrar</Text>
          </Pressable>
        </View>

        <View className="flex-row gap-2 mt-2">
          <Pressable
            onPress={() => atalhoData(0)}
            className="flex-1 border border-gray-300 active:bg-gray-100 rounded py-1.5"
          >
            <Text className="text-[10px] font-bold text-gray-700 text-center">Hoje</Text>
          </Pressable>
          <Pressable
            onPress={() => atalhoData(-1)}
            className="flex-1 border border-gray-300 active:bg-gray-100 rounded py-1.5"
          >
            <Text className="text-[10px] font-bold text-gray-700 text-center">Ontem</Text>
          </Pressable>
          <Pressable
            onPress={() => atalhoData(-2)}
            className="flex-1 border border-gray-300 active:bg-gray-100 rounded py-1.5"
          >
            <Text className="text-[10px] font-bold text-gray-700 text-center">Anteontem</Text>
          </Pressable>
        </View>

        {erroData && (
          <Text className="text-[10px] text-red-600 font-bold mt-2">{erroData}</Text>
        )}

        {servidorOffline && (
          <Text className="text-[10px] text-gray-500 mt-2">
            <Icone nome="wifi" tamanho={10} cor="#6b7280" /> Sem servidor — exibindo os dados
            gravados neste aparelho.
          </Text>
        )}
      </View>

      {carregando && resumos.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#1F3B56" />
        </View>
      ) : (
        <ScrollView
          className="flex-1 min-h-0"
          contentContainerClassName="gap-3 pb-6"
          showsVerticalScrollIndicator={false}
        >
          {resumos.map((resumo) => {
            const corGrupo = resumo.tabela === 'desossa' ? 'bg-green-600' : 'bg-orange-500';
            return (
              <View key={resumo.tabela} className="bg-white border border-gray-300 rounded-md overflow-hidden">
                {/* Cabeçalho do grupo */}
                <View className={`${corGrupo} px-3 py-2 flex-row items-center justify-between`}>
                  <Text className="text-white font-bold text-xs uppercase">
                    {ROTULO_GRUPO[resumo.tabela]}
                  </Text>
                  <Text className="text-white text-[10px] font-bold">
                    {resumo.detalhes.length} entrada(s)
                  </Text>
                </View>

                {resumo.detalhes.length === 0 ? (
                  <View className="p-4 items-center">
                    <Icone nome="inbox" tamanho={24} cor="#9ca3af" />
                    <Text className="text-[11px] text-gray-400 mt-1">
                      Nenhuma entrada em {ROTULO_GRUPO[resumo.tabela]} nesta data
                    </Text>
                  </View>
                ) : (
                  <>
                    {/* Cabeçalho das colunas */}
                    <View className="flex-row items-center bg-gray-50 border-b border-gray-200 px-3 py-1.5">
                      <Text className="flex-1 text-[10px] font-bold text-gray-600">CÓDIGO PRODUTO</Text>
                      <Text className="w-[46px] text-[10px] font-bold text-gray-600 text-right">QTDE PC</Text>
                      <Text className="w-[46px] text-[10px] font-bold text-gray-600 text-right">QTDE CX</Text>
                      <Text className="w-[64px] text-[10px] font-bold text-gray-600 text-right">QTDE KG</Text>
                    </View>

                    {/* Entradas (uma linha por lançamento) */}
                    {resumo.detalhes.map((detalhe) => (
                      <View
                        key={`${resumo.tabela}-${detalhe.codigo}-${detalhe.gtinFrigo}`}
                        className="flex-row items-center border-b border-gray-100 px-3 py-1.5"
                      >
                        <View className="flex-1 pr-1">
                          <Text className="text-[11px] font-bold text-gray-900" numberOfLines={1}>
                            {detalhe.codigoProduto}
                            {detalhe.nomeProduto ? ` ${detalhe.nomeProduto}` : ''}
                          </Text>
                          {detalhe.hora ? (
                            <Text className="text-[9px] text-gray-400">{detalhe.hora}</Text>
                          ) : null}
                        </View>
                        <Text className="w-[46px] text-[11px] text-gray-700 text-right">
                          {formatarInteiro(detalhe.qtdePc)}
                        </Text>
                        <Text className="w-[46px] text-[11px] text-gray-700 text-right">
                          {formatarInteiro(detalhe.qtdeCx)}
                        </Text>
                        <Text className="w-[64px] text-[11px] font-bold text-gray-800 text-right">
                          {formatarPeso(detalhe.qtdeKg)}
                        </Text>
                      </View>
                    ))}

                    {/* Totais por produto */}
                    <View className="bg-gray-50 border-t border-gray-300 px-3 pt-2 pb-1">
                      <Text className="text-[10px] font-bold text-gray-600 uppercase">
                        Totais por produto
                      </Text>
                    </View>
                    {resumo.totaisPorProduto.map((linha) => (
                      <View
                        key={`${resumo.tabela}-total-${linha.codigoProduto}`}
                        className="flex-row items-center border-b border-gray-100 px-3 py-1.5"
                      >
                        <Text className="flex-1 pr-1 text-[11px] font-bold text-gray-900" numberOfLines={1}>
                          {linha.codigoProduto}
                          {linha.nomeProduto ? ` ${linha.nomeProduto}` : ''}
                        </Text>
                        <Text className="w-[46px] text-[11px] font-bold text-gray-800 text-right">
                          {formatarInteiro(linha.qtdePc)}
                        </Text>
                        <Text className="w-[46px] text-[11px] font-bold text-gray-800 text-right">
                          {formatarInteiro(linha.qtdeCx)}
                        </Text>
                        <Text className="w-[64px] text-[11px] font-bold text-gray-800 text-right">
                          {formatarPeso(linha.qtdeKg)}
                        </Text>
                      </View>
                    ))}

                    {/* Total geral do grupo */}
                    <View className="flex-row items-center bg-[#1F3B56] px-3 py-2 mt-1">
                      <Text className="flex-1 text-[11px] font-bold text-white uppercase">
                        Total geral {ROTULO_GRUPO[resumo.tabela]}
                      </Text>
                      <Text className="w-[46px] text-[11px] font-bold text-white text-right">
                        {formatarInteiro(resumo.totalGeral.qtdePc)}
                      </Text>
                      <Text className="w-[46px] text-[11px] font-bold text-white text-right">
                        {formatarInteiro(resumo.totalGeral.qtdeCx)}
                      </Text>
                      <Text className="w-[64px] text-[11px] font-bold text-white text-right">
                        {formatarPeso(resumo.totalGeral.qtdeKg)}
                      </Text>
                    </View>
                  </>
                )}
              </View>
            );
          })}

          {/* Total geral da tela (desossa + miúdos) */}
          <View className="bg-white border-2 border-[#1F3B56] rounded-md overflow-hidden">
            <View className="flex-row items-center bg-[#1F3B56] px-3 py-2">
              <Text className="flex-1 text-[11px] font-bold text-white uppercase">
                Total geral ({formatarDataISO(dataAplicada)})
              </Text>
              <Text className="w-[46px] text-[11px] font-bold text-white text-right">
                {formatarInteiro(totalGeralTela.qtdePc)}
              </Text>
              <Text className="w-[46px] text-[11px] font-bold text-white text-right">
                {formatarInteiro(totalGeralTela.qtdeCx)}
              </Text>
              <Text className="w-[64px] text-[11px] font-bold text-white text-right">
                {formatarPeso(totalGeralTela.qtdeKg)}
              </Text>
            </View>
            <View className="flex-row items-center px-3 py-2">
              <Text className="flex-1 text-[10px] text-gray-600">
                Desossa + miúdos do dia
              </Text>
              <Text className="w-[46px] text-[10px] text-gray-500 text-right">QTDE PC</Text>
              <Text className="w-[46px] text-[10px] text-gray-500 text-right">QTDE CX</Text>
              <Text className="w-[64px] text-[10px] text-gray-500 text-right">QTDE KG</Text>
            </View>
          </View>
        </ScrollView>
      )}
    </View>
  );
};

export default RelatorioProducaoScreen;
