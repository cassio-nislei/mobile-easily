/**
 * Pesagem: leitura de etiquetas da balança (scanner), display e totais.
 *
 * Porta RN (diff do web):
 * - `<form onSubmit>` + `<input inputMode=numeric autoFocus>` viram TextInput
 *   com keyboardType="number-pad", returnKeyType="go", blurOnSubmit={false} e
 *   onSubmitEditing — o Enter do scanner keyboard-wedge do coletor dispara o
 *   submit; no emulador (teclado number-pad sem Enter) usa o botão Pesar.
 * - submeterCodigoDigitado perde o parâmetro FormEvent (não existe em RN).
 * - grid-cols-3 → flex-row flex-wrap w-[32%]; truncate → numberOfLines={1};
 *   overflow-y-auto → ScrollView keyboardShouldPersistTaps="handled"
 *   (permite tocar Pesar com o teclado aberto).
 * - toLocaleDateString('pt-BR') mantido — Intl existe no Hermes/Android.
 * - hover:/shadow-* não portam.
 */

import React, { useEffect, useRef, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { Screen } from '../types';
import { interpretarEtiquetaBalanca, type EtiquetaBalanca } from '../utils/etiquetaBalanca';
import { buscarProdutoPorCodigo } from '../db/repositorios/produtos';
import { buscarNomeProdutoDoPedido } from '../db/repositorios/pedidos';
import { salvarPesagemEmbarque, excluirEmbarquePorGtin, listarEmbarquesPorNome } from '../db/repositorios/embarques';
import { formatarDataISO } from '../utils/datasProducao';
import { useBattery } from '../hooks/useBattery';
import Icone from './Icone';
import PesagemCameraScanner from './PesagemCameraScanner';

interface PesagemScreenProps {
  mudarTela: (tela: Screen) => void;
  /** Modo inicial do botão Ler/Lançar: true = Ler (scanner), false = Lançar (digitação) */
  autoScanner: boolean;
  /** Filtro do pedido selecionado na lista (C000056) */
  codigoFiltro: string | null;
  codClienteFiltro: string | null;
  dataFiltro: string | null;
}

interface RegistroLeitura {
  /** 20 dígitos lidos da etiqueta */
  codigo: string;
  /** Campos extraídos pela interpretação da etiqueta */
  etiqueta: EtiquetaBalanca;
  /** Nome do produto em C000025, ou o próprio código se não encontrado */
  produtoNome: string;
  /** Código do produto (etiqueta.CODPRODUTO) para exibir junto à descrição */
  codigoProduto: string;
  /** Momento da leitura */
  dataHora: string;
  /** CODIGO do registro inserido na EMBARQUE (para excluir depois) */
  codigoEmbarque: number;
}

type StatusLeitura = 'aguardando' | 'lendo' | 'lido' | 'invalido';

/** Modo do botão Ler/Lançar: ler = entrada por scanner, lancar = digitação */
type ModoEntrada = 'ler' | 'lancar';

type ErroPesagem = { mensagem: string } | null;

const formatarPeso = (valor: number) => `${valor.toFixed(2).replace('.', ',')} kg`;

/** dd/mm/aaaa a partir da data ISO (yyyy-mm-dd) da etiqueta — sem parse UTC */
const formatarData = formatarDataISO;

const JANELA_SAIDA_CODIGO_MS = 1000;
const BEEP_SCANNER =
  'data:audio/wav;base64,UklGRiQFAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAFAAAAAGkWiSLPHvEMI/VR4h/d7+fL/aoUDSLPH/gOQveP4+rcX+aY+9YScCGwIPAQavnp5Njc6eRq+fAQsCBwIdYSmPtf5urcj+NC9/gOzx8NIqoUy/3v5x/dUeIj9fEMzx6JImkWAACX6XfdMeEP890Krx3hIhEYNQJW6/PdMeAI8b4IcRwWI6EZaAQq7ZDeUN8Q75YGFxsoIxcblgYQ71DfkN4q7WgEoRkWI3EcvggI8THg891W6zUCERjhIq8d3QoP8zHhd92X6QAAaRaJIs8e8Qwj9VHiH93v58v9qhQNIs8f+A5C94/j6txf5pj71hJwIbAg8BBq+enk2Nzp5Gr58BCwIHAh1hKY+1/m6tyP40L3+A7PHw0iqhTL/e/nH91R4iP18QzPHokiaRYAAJfpd90x4Q/z3QqvHeEiERg1Albr890x4AjxvghxHBYjoRloBCrtkN5Q3xDvlgYXGygjFxuWBhDvUN+Q3irtaAShGRYjcRy+CAjxMeDz3VbrNQIRGOEirx3dCg/zMeF33ZfpAABpFokizx7xDCP1UeIf3e/ny/2qFA0izx/4DkL3j+Pq3F/mmPvWEnAhsCDwEGr56eTY3OnkavnwELAgcCHWEpj7X+bq3I/jQvf4Ds8fDSKqFMv97+cf3VHiI/XxDM8eiSJpFgAAl+l33THhD/PdCq8d4SIRGDUCVuvz3THgCPG+CHEcFiOhGWgEKu2Q3lDfEO+WBhcbKCMXG5YGEO9Q35DeKu1oBKEZFiNxHL4ICPEx4PPdVus1AhEY4SKvHd0KD/Mx4Xfdl+kAAGkWiSLPHvEMI/VR4h/d7+fL/aoUDSLPH/gOQveP4+rcX+aY+9YScCGwIPAQavnp5Njc6eRq+fAQsCBwIdYSmPtf5urcj+NC9/gOzx8NIqoUy/3v5x/dUeIj9fEMzx6JImkWAACX6XfdMeEP890Krx3hIhEYNQJW6/PdMeAI8b4IcRwWI6EZaAQq7ZDeUN8Q75YGFxsoIxcblgYQ71DfkN4q7WgEoRkWI3EcvggI8THg891W6zUCERjhIq8d3QoP8zHhd92X6QAAaRaJIs8e8Qwj9VHiH93v58v9qhQNIs8f+A5C94/j6txf5pj71hJwIbAg8BBq+enk2Nzp5Gr58BCwIHAh1hKY+1/m6tyP40L3+A7PHw0iqhTL/e/nH91R4iP18QzPHokiaRYAAJfpd90x4Q/z3QqvHeEiERg1Albr890x4AjxvghxHBYjoRloBCrtkN5Q3xDvlgYXGygjFxuWBhDvUN+Q3irtaAShGRYjcRy+CAjxMeDz3VbrNQIRGOEirx3dCg/zMeF33ZfpAABpFokizx7xDCP1UeIf3e/ny/2qFA0izx/4DkL3j+Pq3F/mmPvWEnAhsCDwEGr56eTY3OnkavnwELAgcCHWEpj7X+bq3I/jQvf4Ds8fDSKqFMv97+cf3VHiI/XxDM8eiSJpFgAAl+l33THhD/PdCq8d4SIRGDUCVuvz3THgCPG+CHEcFiOhGWgEKu2Q3lDfEO+WBhcbKCMXG5YGEO9Q35DeKu1oBKEZFiNxHL4ICPEx4PPdVus1AhEY4SKvHd0KD/Mx4Xfdl+kAAGkWiSLPHvEMI/VR4h/d7+fL/aoUDSLPH/gOQveP4+rcX+aY+9YScCGwIPAQavnp5Njc6eRq+fAQsCBwIdYSmPtf5urcj+NC9/gOzx8NIg==';

const PesagemScreen: React.FC<PesagemScreenProps> = ({ mudarTela, autoScanner, codigoFiltro, codClienteFiltro, dataFiltro }) => {
  const playerBeep = useAudioPlayer(BEEP_SCANNER);
  const { rotulo: rotuloBateria } = useBattery();
  const [inicioPesagem] = useState(() => {
    const agora = new Date();
    return `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
  });

  // Filtro do pedido selecionado na lista (codigo, codcliente, data do C000056)
  const codigo = codigoFiltro ?? '';
  const codCliente = codClienteFiltro ?? '';
  const data = dataFiltro ?? '';

  const [statusLeitura, setStatusLeitura] = useState<StatusLeitura>('aguardando');
  const [codigoLido, setCodigoLido] = useState('');
  const [codigoDigitado, setCodigoDigitado] = useState('');
  const [scannerAtivo, setScannerAtivo] = useState(false);

  // Botão Ler/Lançar: o Config. Geral (autoScanner) define apenas o modo inicial
  const [modoEntrada, setModoEntrada] = useState<ModoEntrada>(() => (autoScanner ? 'ler' : 'lancar'));

  const [displayPeso, setDisplayPeso] = useState(0);
  const [pesoVerde, setPesoVerde] = useState(false);

  const [erroPesagem, setErroPesagem] = useState<ErroPesagem>(null);

  const [registros, setRegistros] = useState<RegistroLeitura[]>([]);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
  }, []);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scannerAtivoRef = useRef(false);
  const processandoScannerRef = useRef(false);
  const codigosVisiveisRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  // Quando o pedido é selecionado na lista, carrega as pesagens já gravadas
  // na EMBARQUE para esse CODPEDIDO e exibe na lista (mantendo a lista visível).
  useEffect(() => {
    if (!codigoFiltro) {
      setRegistros([]);
      return;
    }
    const embarques = listarEmbarquesPorNome(codigoFiltro);
    const novosRegistros: RegistroLeitura[] = [];
    for (const e of embarques) {
      const etiqueta = interpretarEtiquetaBalanca(e.GTINFRIGO ?? '');
      if (!etiqueta) continue;
      const nomeProduto = buscarNomeProdutoDoPedido(codigoFiltro, e.CODIGOPRODUTO ?? '');
      const produto = buscarProdutoPorCodigo(e.CODIGOPRODUTO ?? '');
      const dataHora = e.DATAEMISSAO
        ? `${e.DATAEMISSAO}${e.HORA ? ' ' + e.HORA : ''}`
        : '';
      novosRegistros.push({
        codigo: e.GTINFRIGO ?? '',
        etiqueta,
        produtoNome: nomeProduto ?? produto?.PRODUTO ?? etiqueta.CODPRODUTO,
        codigoProduto: etiqueta.CODPRODUTO,
        dataHora,
        codigoEmbarque: e.CODIGO ?? 0,
      });
    }
    setRegistros(novosRegistros);
  }, [codigoFiltro]);

  const limparCodigosVisiveis = () => {
    codigosVisiveisRef.current.forEach(clearTimeout);
    codigosVisiveisRef.current.clear();
  };

  const pararScanner = () => {
    scannerAtivoRef.current = false;
    processandoScannerRef.current = false;
    limparCodigosVisiveis();
    setScannerAtivo(false);
  };

  useEffect(() => {
    return () => {
      scannerAtivoRef.current = false;
      processandoScannerRef.current = false;
      limparCodigosVisiveis();
      timers.current.forEach(clearTimeout);
    };
  }, []);

  // Interpreta o código lido (escaneado ou digitado): peso vai pro display,
  // produto é buscado em C000025 e a leitura é computada nos totais
  const processarCodigo = (codigo: string) => {
    const codigoNormalizado = codigo.trim();
    if (!codigoFiltro?.trim() || !codClienteFiltro?.trim() || !dataFiltro?.trim()) {
      setErroPesagem({ mensagem: 'Selecione um pedido completo antes de pesar' });
      setStatusLeitura('invalido');
      return;
    }

    const etiqueta = interpretarEtiquetaBalanca(codigoNormalizado);
    if (!etiqueta) {
      setStatusLeitura('invalido');
      return;
    }
    const nomeProdutoPedido = buscarNomeProdutoDoPedido(codigoFiltro, etiqueta.CODPRODUTO);
    const produto = buscarProdutoPorCodigo(etiqueta.CODPRODUTO);
    const agora = new Date();
    const dataHora = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;

    // Salva a pesagem na tabela EMBARQUE
    let codigoEmbarqueGerado = 0;
    if (codigoFiltro && dataFiltro && codClienteFiltro) {
      const codProdutoInt = parseInt(etiqueta.CODPRODUTO, 10) || 0;
      try {
        codigoEmbarqueGerado = salvarPesagemEmbarque({
          codigoPedido: codigoFiltro,
          dataPedido: dataFiltro,
          codCliente: codClienteFiltro,
          codigoProduto: etiqueta.CODPRODUTO,
          qtde: etiqueta.QTDE,
          pesoKg: etiqueta.PESOKG,
          gtinFrigo: codigoNormalizado,
          codProdutoInt,
        });
      } catch (e) {
        setErroPesagem({ mensagem: e instanceof Error ? e.message : 'Erro ao salvar pesagem' });
        setStatusLeitura('invalido');
        return;
      }
    }

    setErroPesagem(null);
    setStatusLeitura('lido');
    setCodigoLido(codigoNormalizado);
    setDisplayPeso(etiqueta.PESOKG);
    setPesoVerde(true);
    // Último pesado sempre no topo da lista
    setRegistros((prev) => [
      {
        codigo: codigoNormalizado,
        etiqueta,
        produtoNome: nomeProdutoPedido ?? produto?.PRODUTO ?? etiqueta.CODPRODUTO,
        codigoProduto: etiqueta.CODPRODUTO,
        dataHora,
        codigoEmbarque: codigoEmbarqueGerado,
      },
      ...prev,
    ]);

    const t = setTimeout(() => setPesoVerde(false), 1000);
    timers.current.push(t);
  };

  // Exclui a pesagem da lista e da tabela EMBARQUE. Se o registro ainda não
  // foi gravado (codigoEmbarque 0), a exclusão por GTIN é um no-op seguro —
  // e se houver linha com esse GTIN no banco, ela sai junto com o evento
  // pendente do outbox.
  const removerRegistro = (registro: RegistroLeitura) => {
    excluirEmbarquePorGtin(registro.codigo);
    setRegistros((prev) => prev.filter((r) => r.codigo !== registro.codigo));
  };

  // A exclusão é definitiva (apaga a pesagem local e cancela o envio ao
  // servidor) — exige confirmação explícita.
  const confirmarRemoverRegistro = (registro: RegistroLeitura) => {
    Alert.alert(
      'Excluir pesagem',
      `Excluir a pesagem de ${formatarPeso(registro.etiqueta.PESOKG)} (${registro.produtoNome})?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => removerRegistro(registro) },
      ],
      { cancelable: true },
    );
  };

  const iniciarScanner = () => {
    if (modoEntrada !== 'ler') return;
    limparCodigosVisiveis();
    scannerAtivoRef.current = true;
    setScannerAtivo(true);
    setErroPesagem(null);
    setStatusLeitura('lendo');
  };

  const ativarLancamentoManual = () => {
    pararScanner();
    setModoEntrada('lancar');
  };

  const tratarErroScanner = (mensagem: string) => {
    setErroPesagem({ mensagem });
    setStatusLeitura('invalido');
  };

  const receberCodigoScanner = (codigoBruto: string) => {
    const codigoNormalizado = codigoBruto.trim();
    if (!scannerAtivoRef.current || !codigoNormalizado || processandoScannerRef.current) return;

    const timerAnterior = codigosVisiveisRef.current.get(codigoNormalizado);
    if (timerAnterior) {
      clearTimeout(timerAnterior);
    } else {
      processandoScannerRef.current = true;
      try {
        playerBeep.seekTo(0);
        playerBeep.play();
        processarCodigo(codigoNormalizado);
      } catch (erro: unknown) {
        const mensagem = erro instanceof Error ? erro.message : 'Erro inesperado ao processar a leitura';
        tratarErroScanner(mensagem);
      } finally {
        processandoScannerRef.current = false;
      }
    }

    const timerSaida = setTimeout(() => {
      codigosVisiveisRef.current.delete(codigoNormalizado);
    }, JANELA_SAIDA_CODIGO_MS);
    codigosVisiveisRef.current.set(codigoNormalizado, timerSaida);
  };

  // Confirma o código digitado (modo scanner manual) — Enter do teclado/scanner
  const submeterCodigoDigitado = () => {
    if (!codigoDigitado) return;
    setErroPesagem(null);
    processarCodigo(codigoDigitado);
    setCodigoDigitado('');
  };

  const digitarCodigo = (valor: string) => {
    setCodigoDigitado(valor.replace(/\D/g, ''));
    if (statusLeitura === 'invalido') {
      setStatusLeitura('aguardando');
      setErroPesagem(null);
    }
  };

  // Alterna o modo de entrada: Ler (scanner) <-> Lançar (digitação do código)
  const alternarModoEntrada = () => {
    if (modoEntrada === 'ler') {
      pararScanner();
      setModoEntrada('lancar');
      return;
    }
    setModoEntrada('ler');
  };

  // No modo Lançar, o botão Pesar lança o código digitado — mesmo efeito de
  // uma leitura pelo scanner; no modo Ler o peso chega pela leitura
  const pesar = () => {
    if (modoEntrada !== 'lancar' || !codigoDigitado) return;
    setErroPesagem(null);
    processarCodigo(codigoDigitado);
    setCodigoDigitado('');
  };

  // Como a lista fica com o mais recente no topo, a última leitura é o primeiro item
  const ultimaLeitura = registros.length > 0 ? registros[0] : null;
  const qtdePecas = registros.reduce((soma, r) => soma + r.etiqueta.QTDE, 0);
  const total = registros.reduce((soma, r) => soma + r.etiqueta.PESOKG, 0);
  const media = registros.length > 0 ? total / registros.length : 0;

  return (
    <View className="flex-1 px-4 flex flex-col">
      <View className="flex flex-row items-center justify-between mb-4">
        <View className="flex flex-row items-center">
          <Pressable
            onPress={() => {
              pararScanner();
              mudarTela('home');
            }}
            className="mr-3 p-1"
            hitSlop={8}
          >
            <Icone nome="arrow-left" tamanho={20} cor="#4b5563" />
          </Pressable>
          <Text className="text-sm font-bold text-gray-800">PESAGEM</Text>
        </View>
        <Text className="text-xs text-gray-500">
          <Icone nome="battery-full" tamanho={12} cor="#6b7280" /> {rotuloBateria}
        </Text>
      </View>

      <View className="mb-4 border-b border-gray-300 pb-2">
        <Text className="text-gray-800 font-bold text-xs">📅 Início pesagem - {inicioPesagem}</Text>
        <Text className="text-[10px] text-gray-500 mt-1">
          Código: <Text className="font-bold text-gray-700">{codigo || '—'}</Text> · CodCliente:{' '}
          <Text className="font-bold text-gray-700">{codCliente || '—'}</Text> · Data:{' '}
          <Text className="font-bold text-gray-700">{data || '—'}</Text>
        </Text>
      </View>

      {/* Leitura por Código de Barras */}
      <View className="bg-[#6A8296] rounded-md p-3 mb-4 flex flex-col gap-2">
        <Text className="text-white font-medium text-xs">
          Entrada por Código de Barras (etiqueta da balança) —{' '}
          {modoEntrada === 'ler'
            ? 'leitura pelo scanner'
            : 'lançamento por código digitado (botão Pesar)'}
        </Text>
        <View className="flex flex-row items-center justify-between bg-white rounded p-2 border border-gray-300 gap-2">
          {statusLeitura === 'aguardando' && (
            <Text className="text-gray-500 text-xs mr-2 flex-1" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
              Aguardando...
            </Text>
          )}
          {statusLeitura === 'lendo' && (
            <Text className="text-yellow-600 text-xs mr-2" style={{ fontFamily: 'monospace' }}>
              Lendo código...
            </Text>
          )}
          {statusLeitura === 'invalido' && (
            <Text className="text-red-600 text-xs mr-2 flex-1" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
              {erroPesagem?.mensagem ?? 'Código inválido — não é etiqueta da balança'}
            </Text>
          )}
          {statusLeitura === 'lido' && (
            <Text className="text-green-600 text-xs mr-2 flex-1" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
              <Text className="font-bold">{codigoLido}</Text> |{' '}
              {formatarPeso(ultimaLeitura?.etiqueta.PESOKG ?? 0)}
            </Text>
          )}
          {modoEntrada === 'ler' && (
            <Pressable
              onPress={scannerAtivo ? pararScanner : iniciarScanner}
              className="bg-[#1F3B56] active:bg-gray-800 px-3 py-1.5 rounded"
            >
              <Text className="text-white text-[10px] font-bold">
                <Icone nome={scannerAtivo ? 'stop' : 'camera'} tamanho={10} cor="#FFFFFF" />{' '}
                {scannerAtivo ? 'PARAR' : 'SCANEAR'}
              </Text>
            </Pressable>
          )}
        </View>
        {modoEntrada === 'ler' && scannerAtivo && (
          <PesagemCameraScanner
            ativo={scannerAtivo}
            onCodigoLido={receberCodigoScanner}
            onErro={tratarErroScanner}
            onFallbackManual={ativarLancamentoManual}
          />
        )}
        {modoEntrada === 'lancar' && (
          <TextInput
            keyboardType="number-pad"
            returnKeyType="go"
            blurOnSubmit={false}
            autoFocus
            value={codigoDigitado}
            onChangeText={digitarCodigo}
            onSubmitEditing={submeterCodigoDigitado}
            placeholder="Digite os dígitos da etiqueta e pressione Pesar"
            placeholderTextColor="#9ca3af"
            className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs bg-white text-gray-900"
            style={{ fontFamily: 'monospace' }}
          />
        )}
      </View>

      {/* Display Mini */}
      <View className="flex flex-row justify-between gap-2 mb-4">
        <View className="flex-1 bg-white border border-gray-300 rounded-md p-3 flex flex-col justify-center">
          <Text className="text-xs text-gray-500 font-bold mb-1">Display balança</Text>
          <Text
            className={`text-2xl font-bold tracking-tighter ${pesoVerde ? 'text-green-600' : 'text-gray-900'}`}
          >
            {formatarPeso(displayPeso)}
          </Text>
        </View>
        <View className="flex flex-col gap-2 w-24">
          <Pressable
            onPress={pesar}
            className="bg-[#1F3B56] py-2 rounded-md flex-1 justify-center"
          >
            <Text className="text-white font-bold uppercase text-[10px] text-center">Pesar</Text>
          </Pressable>
          <Pressable
            onPress={alternarModoEntrada}
            className="bg-[#1F3B56] active:bg-gray-800 py-2 rounded-md flex-1 justify-center"
          >
            <Text className="text-white font-bold uppercase text-[10px] text-center">
              {modoEntrada === 'ler' ? 'Ler' : 'Lançar'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Computação das leituras: QTDE / KG / Produto e, abaixo, o Pedido */}
      <View className="bg-white border border-gray-300 rounded-md p-3 mb-4">
        <View className="flex-row flex-wrap gap-2 mb-2">
          <View className="w-[32%] items-center">
            <Text className="text-[10px] text-gray-600">QTDE</Text>
            <Text className="text-xs font-bold text-gray-800">{qtdePecas}</Text>
          </View>
          <View className="w-[32%] items-center">
            <Text className="text-[10px] text-gray-600">KG</Text>
            <Text className="text-xs font-bold text-gray-800">{formatarPeso(total)}</Text>
          </View>
          <View className="w-[32%] items-center overflow-hidden">
            <Text className="text-[10px] text-gray-600">Produto</Text>
            <Text className="text-xs font-bold text-gray-800" numberOfLines={1}>
              {ultimaLeitura ? `${ultimaLeitura.codigoProduto} - ${ultimaLeitura.produtoNome}` : '—'}
            </Text>
          </View>
        </View>
        <View className="border-t border-gray-200 pt-2 flex flex-row justify-between items-center">
          <Text className="text-[10px] text-gray-600 font-bold">Pedido</Text>
          <Text className="text-xs font-bold text-gray-800" numberOfLines={1}>
            {codigo || '—'}
          </Text>
        </View>
      </View>

      {/* Resumo */}
      <View className="bg-gray-300 rounded-md p-2 flex flex-row justify-between mb-4">
        <View className="items-center">
          <Text className="text-[10px] text-gray-600">Pesagens:</Text>
          <Text className="text-xs font-bold text-gray-800">{registros.length}</Text>
        </View>
        <View className="items-center">
          <Text className="text-[10px] text-gray-600">Peso médio:</Text>
          <Text className="text-xs font-bold text-gray-800">{formatarPeso(media)}</Text>
        </View>
        <View className="items-center">
          <Text className="text-[10px] text-gray-600">Peso total:</Text>
          <Text className="text-xs font-bold text-gray-800">{formatarPeso(total)}</Text>
        </View>
      </View>

      {/* Lista de leituras — área rolável da tela */}
      <ScrollView
        className="flex-1 min-h-0 mb-4"
        contentContainerClassName="gap-2"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {registros.map((registro, index) => (
          <View
            key={`${registro.codigo}-${index}`}
            className="bg-white border border-blue-200 rounded-md p-3 flex flex-row justify-between items-center"
          >
            <View className="min-w-0 flex-1">
              <Text className="font-bold text-sm text-gray-900">
                {formatarPeso(registro.etiqueta.PESOKG)}{' '}
                <Text className="font-normal text-gray-500 text-xs">
                  {registro.codigoProduto} - {registro.produtoNome}
                </Text>
              </Text>
              <Text className="text-[10px] text-gray-500" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
                {registro.codigo}
              </Text>
              <Text className="text-[10px] text-gray-500">
                Qtde {registro.etiqueta.QTDE} · Produção {formatarData(registro.etiqueta.DATAPRODUCAO)} ·{' '}
                {registro.dataHora}
              </Text>
            </View>
            <Pressable
              onPress={() => confirmarRemoverRegistro(registro)}
              className="p-2 active:bg-red-50 rounded"
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={`Excluir pesagem de ${formatarPeso(registro.etiqueta.PESOKG)} de ${registro.produtoNome}`}
              accessibilityHint="Remove a pesagem da lista e cancela o envio ao servidor"
            >
              <Icone nome="trash-alt" tamanho={16} cor="#dc2626" />
            </Pressable>
          </View>
        ))}
      </ScrollView>

      <Pressable
        onPress={() => {
          pararScanner();
          mudarTela('home');
        }}
        className="w-full bg-[#1F3B56] active:bg-gray-800 py-3 rounded-md"
      >
        <Text className="text-white font-bold uppercase text-sm text-center">Finalizar Pesagem</Text>
      </Pressable>
    </View>
  );
};

export default PesagemScreen;
