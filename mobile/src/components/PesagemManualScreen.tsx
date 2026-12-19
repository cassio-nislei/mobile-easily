/**
 * Pesagem Manual: lançamento de quantidade/peso digitados (sem etiqueta).
 *
 * Porta RN (diff do web):
 * - Dropdown de busca de produtos: mantém `absolute` + `zIndex`, com ScrollView
 *   interno (max-h-48); o `document.addEventListener('mousedown')` de "fechar ao
 *   clicar fora" não existe em RN — fecha ao selecionar item ou botão X.
 * - `onClick/onFocus` do input → só `onFocus` (abre a busca se o campo está vazio).
 * - Peso (kg): abre com o valor padrão "0,00" e usa digitação progressiva
 *   por dígitos (buffer de dígitos — cada dígito entra pela direita e os
 *   anteriores deslizam para a esquerda: 1 -> "0,01", 5 -> "0,15",
 *   0 -> "1,50", 2 -> "15,02"), com o cursor fixo no fim do campo. O valor
 *   numérico é obtido por `parseNumeroBR`.
 * - Layout: Quantidade, Peso (kg) e o botão PESAR ficam na MESMA linha
 *   (labels acima das entradas, entradas alinhadas), no mesmo formato da
 *   tela de Desossa/Miúdos. O botão só habilita com quantidade E peso
 *   maiores que zero.
 * - `input type=number` (quantidade) → number-pad + parseInt de dígitos.
 * - `fa-spinner fa-spin` → ActivityIndicator; truncate → numberOfLines={1};
 *   shadow/transition removidos.
 * - Refs mortos do web não portados: buscaInputRef (nunca recebia .focus()) e
 *   buscaContainerRef (só o listener mousedown usava). `timers` é usado de
 *   verdade e foi mantido.
 */

import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { Screen } from '../types';
import { interpretarEtiquetaBalanca } from '../utils/etiquetaBalanca';
import { extrairDiaMesDeISO, formatarDataISO, obterDataLocalISO } from '../utils/datasProducao';
import { buscarProdutoPorCodigo, buscarProdutos } from '../db/repositorios/produtos';
import { buscarNomeProdutoDoPedido } from '../db/repositorios/pedidos';
import {
  salvarPesagemEmbarque,
  excluirEmbarquePorGtin,
  listarEmbarques,
  listarEmbarquesPorNome,
} from '../db/repositorios/embarques';
import { useBattery } from '../hooks/useBattery';
import Icone from './Icone';

interface PesagemManualScreenProps {
  mudarTela: (tela: Screen) => void;
  /** Filtro do pedido selecionado na lista (C000056) */
  codigoFiltro: string | null;
  codClienteFiltro: string | null;
  dataFiltro: string | null;
}

interface RegistroLeitura {
  /** 20 dígitos lidos da etiqueta (ou gerado manualmente) */
  codigo: string;
  /** Campos extraídos/definidos para a pesagem manual */
  etiqueta: {
    CODPRODUTO: string;
    QTDE: number;
    PESOKG: number;
    DATAPRODUCAO: string;
  };
  /** Nome do produto em C000025, ou o próprio código se não encontrado */
  produtoNome: string;
  /** Código do produto para exibir junto à descrição */
  codigoProduto: string;
  /** Momento da leitura */
  dataHora: string;
  /** CODIGO do registro inserido na EMBARQUE (para excluir depois) */
  codigoEmbarque: number;
}

type ErroPesagem = { mensagem: string } | null;

const formatarPeso = (valor: number) => `${valor.toFixed(2).replace('.', ',')} kg`;

/** Converte pt-BR ("8,5") ou en ("8.5") para número — o decimal-pad entrega vírgula */
const parseNumeroBR = (valor: string) => parseFloat(valor.replace(',', '.')) || 0;

/** Dígitos do valor padrão do campo "Peso (kg)" ("0,00" -> "000"). */
const PESO_DIGITOS_PADRAO = '000';

/** Valor padrão exibido no campo "Qtde" ao abrir a tela e após gravar. */
const QTDE_PADRAO = 1;

/** Limite de dígitos do peso (99999,99 kg). */
const MAX_DIGITOS_PESO = 7;

/**
 * Formata o buffer de dígitos do campo "Peso (kg)": os dois últimos dígitos
 * são as casas decimais e os zeros à esquerda do inteiro são omitidos
 * (ex.: "001" -> "0,01"; "0015" -> "0,15"; "0150" -> "1,50";
 * "1502" -> "15,02").
 */
const formatarPesoCampo = (digitos: string): string => {
  const preenchido = digitos.padStart(3, '0');
  const inteiro = preenchido.slice(0, -2).replace(/^0+(?=\d)/, '') || '0';
  const decimal = preenchido.slice(-2);
  return `${inteiro},${decimal}`;
};

/** Normaliza o buffer de dígitos do peso (mínimo "000", máximo MAX_DIGITOS_PESO). */
const normalizarDigitosPeso = (digitos: string): string => {
  const limpo = digitos.replace(/\D/g, '').padStart(3, '0');
  return limpo.length > MAX_DIGITOS_PESO ? limpo.slice(-MAX_DIGITOS_PESO) : limpo;
};

/** Texto exibido no campo de peso para um buffer de dígitos. */
const textoPesoDoBuffer = (digitos: string): string => formatarPesoCampo(digitos);

/**
 * Calcula o novo buffer de dígitos a partir do texto nativo do campo:
 * texto MAIOR que o valor exibido = dígito novo entrou pela direita;
 * texto MENOR = backspace (desfaz o último dígito).
 */
const aplicarDigitoPeso = (texto: string, valorAtual: string, bufferAtual: string): string => {
  if (texto.length > valorAtual.length) {
    return normalizarDigitosPeso(texto.replace(/\D/g, ''));
  }
  if (texto.length < valorAtual.length) {
    return normalizarDigitosPeso(bufferAtual.slice(0, -1));
  }
  return bufferAtual;
};

/** Gera um código válido (padrão de 20 dígitos) para a pesagem manual. */
const gerarCodigoManual = (
  codProduto: string,
  qtde: number,
  peso: number,
  dataProducaoISO: string,
) => {
  const qtdeStr = String(qtde).padStart(2, '0');
  const pesoStr = String(Math.round(peso * 100)).padStart(4, '0');
  const producao = extrairDiaMesDeISO(dataProducaoISO);
  const aleatorio = String(Math.floor(1000 + Math.random() * 9000));
  return `${codProduto}${qtdeStr}${pesoStr}${producao}${aleatorio}`;
};

/** Consulta o repositório local e tenta novos sufixos antes de salvar. */
const gerarCodigoManualUnico = (
  codProduto: string,
  qtde: number,
  peso: number,
  dataProducaoISO: string,
) => {
  const codigosExistentes = new Set(listarEmbarques(10000).map((embarque) => embarque.GTINFRIGO));
  for (let tentativa = 0; tentativa < 100; tentativa += 1) {
    const codigo = gerarCodigoManual(codProduto, qtde, peso, dataProducaoISO);
    if (!codigosExistentes.has(codigo)) return codigo;
  }
  throw new Error('Não foi possível gerar uma etiqueta única. Tente novamente.');
};

const PesagemManualScreen: React.FC<PesagemManualScreenProps> = ({
  mudarTela,
  codigoFiltro,
  codClienteFiltro,
  dataFiltro,
}) => {
  const { rotulo: rotuloBateria } = useBattery();
  const [inicioPesagem] = useState(() => {
    const agora = new Date();
    return `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
  });

  // Filtro do pedido selecionado na lista
  const codigo = codigoFiltro ?? '';
  const codCliente = codClienteFiltro ?? '';
  const data = dataFiltro ?? '';

  const [salvando, setSalvando] = useState(false);
  const [erroPesagem, setErroPesagem] = useState<ErroPesagem>(null);
  const [dataProducaoISO, setDataProducaoISO] = useState(() => obterDataLocalISO());

  // Estados do formulário manual
  const [codigoProdutoDigitado, setCodigoProdutoDigitado] = useState('');
  const [produtoNomeEncontrado, setProdutoNomeEncontrado] = useState('');
  const [quantidade, setQuantidade] = useState(QTDE_PADRAO);
  // Peso: buffer de dígitos (digitação progressiva — o texto exibido é
  // formatado a partir do buffer, nunca o texto cru do teclado). Abre com o
  // valor padrão "0,00"; o primeiro dígito já entra à direita ("0,01").
  const [pesoDigitos, setPesoDigitos] = useState(PESO_DIGITOS_PADRAO);
  const pesoTexto = textoPesoDoBuffer(pesoDigitos);
  const peso = parseNumeroBR(pesoTexto);
  /**
   * O botão PESAR só pode ser acionado com quantidade E peso maiores que
   * zero — nunca um lançamento com valor zero/negativo.
   */
  const podePesar = quantidade > 0 && peso > 0;

  // Estados para busca de produtos
  const [mostrarBuscaProdutos, setMostrarBuscaProdutos] = useState(false);
  const [termoBuscaProduto, setTermoBuscaProduto] = useState('');
  const [produtosEncontrados, setProdutosEncontrados] = useState<Array<{ CODIGO: string; PRODUTO: string }>>([]);
  const [buscandoProdutos, setBuscandoProdutos] = useState(false);

  const [registros, setRegistros] = useState<RegistroLeitura[]>([]);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
    };
  }, []);

  // Quando o pedido é selecionado na lista, carrega as pesagens já gravadas
  // na EMBARQUE para esse CODPEDIDO e exibe na lista
  useEffect(() => {
    if (!codigoFiltro) {
      setRegistros([]);
      return;
    }
    const embarques = listarEmbarquesPorNome(codigoFiltro);
    const novosRegistros: RegistroLeitura[] = [];
    for (const e of embarques) {
      const codProduto = e.CODIGOPRODUTO ?? '';
      const qtde = e.QTDEPC ?? 0;
      const pesoKg = e.QTDEKG ?? 0;
      const etiquetaInterpretada = interpretarEtiquetaBalanca(e.GTINFRIGO ?? '');
      const dataProducao = etiquetaInterpretada?.DATAPRODUCAO ?? '';
      const etiqueta = {
        CODPRODUTO: codProduto,
        QTDE: qtde,
        PESOKG: pesoKg,
        DATAPRODUCAO: dataProducao,
      };
      const nomeProdutoPedido = buscarNomeProdutoDoPedido(codigoFiltro, codProduto);
      const produto = buscarProdutoPorCodigo(codProduto);
      const dataHora = e.DATAEMISSAO
        ? `${e.DATAEMISSAO}${e.HORA ? ' ' + e.HORA : ''}`
        : '';
      novosRegistros.push({
        codigo: e.GTINFRIGO ?? '',
        etiqueta,
        produtoNome: nomeProdutoPedido ?? produto?.PRODUTO ?? codProduto,
        codigoProduto: codProduto,
        dataHora,
        codigoEmbarque: e.CODIGO ?? 0,
      });
    }
    setRegistros(novosRegistros);
  }, [codigoFiltro]);

  // Busca produto ao digitar código (busca exata por CODIGO)
  const buscarProduto = (cod: string) => {
    const nomeProdutoPedido = codigoFiltro
      ? buscarNomeProdutoDoPedido(codigoFiltro, cod)
      : null;
    const produto = buscarProdutoPorCodigo(cod);
    if (nomeProdutoPedido) {
      setProdutoNomeEncontrado(nomeProdutoPedido);
    } else if (produto) {
      // PRODUTO é nullable no repositório (bug latente no web, invisível ao Vite)
      setProdutoNomeEncontrado(produto.PRODUTO ?? '');
    } else {
      setProdutoNomeEncontrado('Produto não encontrado');
    }
  };

  // Busca produtos por termo (para o dropdown de busca)
  const buscarProdutosLista = (termo: string) => {
    if (!termo.trim()) {
      setProdutosEncontrados([]);
      return;
    }
    setBuscandoProdutos(true);
    const resultados = buscarProdutos(termo, 50);
    setProdutosEncontrados(resultados.map((p) => ({ CODIGO: p.CODIGO, PRODUTO: p.PRODUTO ?? '' })));
    setBuscandoProdutos(false);
  };

  // Seleciona produto da lista de busca
  const selecionarProduto = (produto: { CODIGO: string; PRODUTO: string }) => {
    setCodigoProdutoDigitado(produto.CODIGO);
    setProdutoNomeEncontrado(produto.PRODUTO);
    setMostrarBuscaProdutos(false);
    setTermoBuscaProduto('');
    setProdutosEncontrados([]);
  };

  /**
   * Digitação progressiva do peso: cada dígito digitado entra pela direita e
   * os dígitos anteriores deslizam para a esquerda — 1 -> "0,01", 5 -> "0,15",
   * 0 -> "1,50", 2 -> "15,02". O backspace desfaz o último dígito digitado.
   */
  const digitarPeso = (texto: string) => {
    setPesoDigitos((atual) => aplicarDigitoPeso(texto, textoPesoDoBuffer(atual), atual));
  };

  // Processa o código manual: salva na EMBARQUE
  const processarPesagemManual = () => {
    if (!codigoProdutoDigitado) {
      setErroPesagem({ mensagem: 'Informe o código do produto' });
      return;
    }
    if (quantidade <= 0) {
      setErroPesagem({ mensagem: 'Qtde deve ser maior que zero' });
      return;
    }
    if (peso <= 0) {
      setErroPesagem({ mensagem: 'Peso deve ser maior que zero' });
      return;
    }
    if (!codigoFiltro || !dataFiltro || !codClienteFiltro) {
      setErroPesagem({ mensagem: 'Nenhum pedido selecionado' });
      return;
    }

    setSalvando(true);
    setErroPesagem(null);

    const dataProducaoAtual = obterDataLocalISO();
    const codProdutoInt = parseInt(codigoProdutoDigitado, 10) || 0;

    try {
      const etiquetaCod = gerarCodigoManualUnico(
        codigoProdutoDigitado,
        quantidade,
        peso,
        dataProducaoAtual,
      );
      const codigoEmbarqueGerado = salvarPesagemEmbarque({
        codigoPedido: codigoFiltro,
        dataPedido: dataFiltro,
        codCliente: codClienteFiltro,
        codigoProduto: codigoProdutoDigitado,
        qtde: quantidade,
        pesoKg: peso,
        gtinFrigo: etiquetaCod,
        codProdutoInt,
      });

      const agora = new Date();
      const dataHora = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
      setDataProducaoISO(dataProducaoAtual);

      const novoRegistro: RegistroLeitura = {
        codigo: etiquetaCod,
        etiqueta: {
          CODPRODUTO: codigoProdutoDigitado,
          QTDE: quantidade,
          PESOKG: peso,
          DATAPRODUCAO: dataProducaoAtual,
        },
        produtoNome: produtoNomeEncontrado || codigoProdutoDigitado,
        codigoProduto: codigoProdutoDigitado,
        dataHora,
        codigoEmbarque: codigoEmbarqueGerado,
      };

      setRegistros((prev) => [novoRegistro, ...prev]);

      // REGRA DE NEGOCIO: o campo "Código do Produto" e o nome do produto
      // NÃO são limpos após gravar — eles permanecem na tela para o usuário
      // registrar outro embarque do mesmo produto sem redigitar o código.
      // Só o usuário altera: botão "X" (limpar), busca de outro produto ou
      // digitação de outro código. Quantidade e peso voltam aos padrões.
      setQuantidade(QTDE_PADRAO);
      setPesoDigitos(PESO_DIGITOS_PADRAO);

      const t = setTimeout(() => setSalvando(false), 1500);
      timers.current.push(t);
    } catch (e) {
      setSalvando(false);
      setErroPesagem({ mensagem: e instanceof Error ? e.message : 'Erro ao salvar pesagem' });
    }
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

  // Como a lista fica com o mais recente no topo, a última leitura é o primeiro item
  const ultimaLeitura = registros.length > 0 ? registros[0] : null;
  const qtdePecas = registros.reduce((soma, r) => soma + r.etiqueta.QTDE, 0);
  const total = registros.reduce((soma, r) => soma + r.etiqueta.PESOKG, 0);
  const media = registros.length > 0 ? total / registros.length : 0;

  // Sem pedido selecionado: mostra tela de solicitação
  if (!codigoFiltro) {
    return (
      <View className="flex-1 px-4">
        <View className="flex flex-row items-center mb-4 border-b border-gray-300 pb-2">
          <Pressable onPress={() => mudarTela('home')} className="mr-4 p-1" hitSlop={8}>
            <Icone nome="arrow-left" tamanho={20} cor="#4b5563" />
          </Pressable>
          <Text className="text-lg font-bold text-gray-800">PESAGEM MANUAL</Text>
        </View>

        <View className="flex-1 items-center justify-center">
          <View className="bg-white border border-gray-300 rounded-lg p-8 items-center w-full">
            <Icone nome="exclamation-circle" tamanho={36} cor="#6A8296" />
            <Text className="text-lg font-bold text-gray-800 mb-2 mt-4 text-center">
              Nenhum pedido selecionado
            </Text>
            <Text className="text-gray-600 text-sm mb-6 text-center">
              Selecione um pedido na tela inicial para iniciar a pesagem manual.
            </Text>
            <Pressable
              onPress={() => mudarTela('home')}
              className="bg-[#1F3B56] active:bg-gray-800 py-3 px-6 rounded-md"
            >
              <Text className="text-white font-bold uppercase text-sm text-center">
                Voltar e Selecionar Pedido
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 px-4 flex flex-col">
      <View className="flex flex-row items-center justify-between mb-4 shrink-0">
        <View className="flex flex-row items-center">
          <Pressable onPress={() => mudarTela('home')} className="mr-3 p-1" hitSlop={8}>
            <Icone nome="arrow-left" tamanho={18} cor="#4b5563" />
          </Pressable>
          <Text className="text-sm font-bold text-gray-800">PESAGEM MANUAL</Text>
        </View>
        <Text className="text-xs text-gray-500">
          <Icone nome="battery-full" tamanho={12} cor="#6b7280" /> {rotuloBateria}
        </Text>
      </View>

      <View className="mb-4 border-b border-gray-300 pb-2 shrink-0">
        <Text className="text-gray-800 font-bold text-xs">📅 Início pesagem - {inicioPesagem}</Text>
        <Text className="text-[10px] text-gray-500 mt-1">
          Código: <Text className="font-bold text-gray-700">{codigo || '—'}</Text> · CodCliente:{' '}
          <Text className="font-bold text-gray-700">{codCliente || '—'}</Text> · Data:{' '}
          <Text className="font-bold text-gray-700">{data || '—'}</Text>
        </Text>
      </View>

      {/* Formulário de Lançamento Manual */}
      <View className="bg-white border border-gray-300 p-4 rounded-md mb-4 shrink-0">
        <Text className="text-gray-800 font-bold text-xs mb-1">Lançamento Manual</Text>
        <Text className="text-[10px] text-gray-500 mb-3">
          Produção: {formatarDataISO(dataProducaoISO)}
        </Text>

        {/* Busca de Produto */}
        <View className="mb-3 relative z-10">
          <Text className="text-xs font-bold text-gray-700 mb-1">Código do Produto</Text>
          <View className="relative">
            <View className="absolute left-3 top-3">
              <Icone nome="search" tamanho={14} cor="#9ca3af" />
            </View>
            <TextInput
              value={codigoProdutoDigitado}
              onChangeText={(val) => {
                setCodigoProdutoDigitado(val);
                if (val.length >= 3) buscarProduto(val);
              }}
              onFocus={() => {
                // Abre busca ao focar se vazio
                if (!codigoProdutoDigitado) {
                  setTermoBuscaProduto('');
                  setProdutosEncontrados([]);
                  setMostrarBuscaProdutos(true);
                }
              }}
              placeholder="Digite o código do produto ou toque para buscar..."
              placeholderTextColor="#9ca3af"
              className="w-full border border-gray-300 rounded p-2 pl-8 pr-8 text-sm bg-white text-gray-900"
            />
            {codigoProdutoDigitado !== '' && (
              <Pressable
                onPress={() => {
                  setCodigoProdutoDigitado('');
                  setProdutoNomeEncontrado('');
                  setMostrarBuscaProdutos(false);
                }}
                className="absolute right-3 top-3"
                hitSlop={8}
              >
                <Icone nome="times" tamanho={14} cor="#9ca3af" />
              </Pressable>
            )}
          </View>

          {/* Dropdown de busca de produtos — dentro do mesmo container */}
          {mostrarBuscaProdutos && (
            <View className="absolute left-0 right-0 top-full z-10 mt-1 bg-white border border-gray-300 rounded-md">
              <View className="p-2 border-b border-gray-200">
                <TextInput
                  value={termoBuscaProduto}
                  onChangeText={(val) => {
                    setTermoBuscaProduto(val);
                    buscarProdutosLista(val);
                  }}
                  placeholder="Buscar por nome ou código..."
                  placeholderTextColor="#9ca3af"
                  autoFocus
                  className="w-full border border-gray-300 rounded p-2 text-xs bg-white text-gray-900"
                />
              </View>
              <ScrollView className="max-h-48" keyboardShouldPersistTaps="handled">
                {buscandoProdutos ? (
                  <View className="p-3 flex-row items-center justify-center gap-2">
                    <ActivityIndicator size="small" color="#6A8296" />
                    <Text className="text-gray-500 text-xs">Buscando...</Text>
                  </View>
                ) : termoBuscaProduto !== '' && produtosEncontrados.length === 0 ? (
                  <Text className="p-3 text-center text-gray-500 text-xs">
                    Nenhum produto encontrado
                  </Text>
                ) : (
                  produtosEncontrados.map((produto, indice) => (
                    <Pressable
                      key={produto.CODIGO}
                      onPress={() => selecionarProduto(produto)}
                      className={`w-full p-2 active:bg-gray-50 ${indice > 0 ? 'border-t border-gray-100' : ''}`}
                    >
                      <Text className="font-medium text-gray-900 text-sm" numberOfLines={1}>
                        {produto.CODIGO} - {produto.PRODUTO}
                      </Text>
                    </Pressable>
                  ))
                )}
              </ScrollView>
            </View>
          )}

          {produtoNomeEncontrado !== '' && (
            <Text className="text-xs mt-1 text-gray-600">{produtoNomeEncontrado}</Text>
          )}
        </View>

        {/* Lançamento Quantidade e Peso — Qtde, Peso (kg) e botão PESAR na mesma linha */}
        <View className="flex-row flex-wrap items-end gap-3 mb-4">
          <View className="w-[17%]">
            <Text className="text-xs font-bold text-gray-700 mb-1">Qtde</Text>
            <TextInput
              keyboardType="number-pad"
              value={quantidade ? String(quantidade) : ''}
              onChangeText={(v) => setQuantidade(parseInt(v.replace(/\D/g, ''), 10) || 0)}
              selectTextOnFocus
              className="w-full border border-gray-300 rounded p-2 text-lg text-center font-bold text-gray-800 bg-white"
            />
          </View>
          <View className="w-[34%]">
            <Text className="text-xs font-bold text-gray-700 mb-1">Peso (kg)</Text>
            <TextInput
              keyboardType="decimal-pad"
              value={pesoTexto}
              onChangeText={digitarPeso}
              selection={{ start: pesoTexto.length, end: pesoTexto.length }}
              className="w-full border border-gray-300 rounded p-2 text-lg text-center font-bold text-gray-800 bg-white"
            />
          </View>

          {/* Botão PESAR — mesma linha da entrada "Peso (kg)" */}
          <Pressable
            onPress={processarPesagemManual}
            disabled={salvando || !podePesar}
            className={`w-[37.5%] py-3 rounded-md ${salvando ? 'bg-green-600' : podePesar ? 'bg-[#1F3B56] active:bg-gray-800' : 'bg-gray-400'}`}
          >
            <Text className="text-white font-bold uppercase text-sm text-center">
              {salvando ? '✓ Salvo com Sucesso' : 'PESAR'}
            </Text>
          </Pressable>
        </View>

        {erroPesagem && (
          <View className="bg-red-50 border border-red-200 rounded p-2 mb-3">
            <Text className="text-red-700 text-xs">{erroPesagem.mensagem}</Text>
          </View>
        )}
      </View>

      {/* Computação das leituras: QTDE / KG / Produto e, abaixo, o Pedido */}
      <View className="bg-white border border-gray-300 rounded-md p-3 mb-4 shrink-0">
        <View className="flex-row flex-wrap gap-2 mb-2">
          <View className="w-[32%] items-center">
            <Text className="text-[10px] text-gray-600">QTDE</Text>
            <Text className="text-xs font-bold text-gray-800">{qtdePecas}</Text>
          </View>
          <View className="w-[32%] items-center">
            <Text className="text-[10px] text-gray-600">KG</Text>
            <Text className="text-xs font-bold text-gray-800">{formatarPeso(total)}</Text>
          </View>
          <View className="w-[32%] overflow-hidden items-center">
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
      <View className="bg-gray-300 rounded-md p-2 flex flex-row justify-between mb-4 shrink-0">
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
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {registros.length === 0 ? (
          <Text className="text-gray-400 text-sm text-center py-8">Nenhuma pesagem lançada</Text>
        ) : (
          registros.map((registro, index) => (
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
                  Qtde {registro.etiqueta.QTDE} · Produção{' '}
                  {formatarDataISO(registro.etiqueta.DATAPRODUCAO)} · {registro.dataHora}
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
          ))
        )}
      </ScrollView>

      <Pressable
        onPress={() => mudarTela('home')}
        className="w-full bg-[#1F3B56] active:bg-gray-800 py-3 rounded-md shrink-0"
      >
        <Text className="text-white font-bold uppercase text-sm text-center">
          Finalizar Pesagem
        </Text>
      </Pressable>
    </View>
  );
};

export default PesagemManualScreen;
