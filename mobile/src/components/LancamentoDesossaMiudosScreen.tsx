/**
 * Lançamento de Desossa e Miúdos — tela única de entrada de produção.
 *
 * - A tabela de destino (DESOSSA ou MIUDOS) NÃO é escolhida aqui: vem das
 *   Config. Gerais e a tela apenas respeita a configuração persistida.
 *   Desossa/miudos são ENTRADA no Firebird — não têm nenhuma relação com
 *   embarque (saída).
 * - Dois modos de entrada:
 *   • Manual: código do produto (com busca dropdown), quantidade e peso
 *     (decimal-pad, vírgula pt-BR).
 *   • Automático: leitura de GTIN-13 por câmera para localizar o produto
 *     por CODBARRA; depois o usuário digita peso e quantidade.
 * - Lista de lançamentos abaixo do formulário. Sem seção de resumo e sem
 *   toggle de tabela.
 * - Grava em DESOSSA (desossa) ou MIUDOS (miudos) conforme a Config. Geral,
 *   com endpoints de sincronismo próprios (/api/data/desossa e
 *   /api/data/miudos).
 *
 * REGRAS DE NEGOCIO (entrada de produção — NÃO depende de pedido):
 * - O lançamento é uma ENTRADA de produção: não exige pedido selecionado.
 *   O código exibido é sempre ddmmyy do dia e o cliente é sempre 000001.
 * - A lista mostra somente os lançamentos cadastrados na data atual: os de
 *   outras datas somem da lista.
 * - O código do produto gravado é exatamente o que está no campo
 *   "Código do Produto", que permanece preenchido após gravar (só o usuário
 *   o altera).
 * - A tabela usada (desossa/miudos) vem da Config. Geral e é persistida.
 */

import React, { useEffect, useRef, useState } from 'react';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { Screen } from '../types';
import { interpretarEtiquetaBalanca } from '../utils/etiquetaBalanca';
import { extrairDiaMesDeISO, formatarDataISO, formatarDDMMYY, obterDataLocalISO } from '../utils/datasProducao';
import {
  buscarProdutoPorCodigo,
  buscarProdutoPorCodigoBarra,
  buscarProdutoPorCodigoNormalizado,
  buscarProdutos,
} from '../db/repositorios/produtos';
import {
  salvarLancamentoDesossa,
  excluirDesossaPorGtin,
  listarDesossa,
  listarDesossaPorDataCadastro,
} from '../db/repositorios/desossaMiudos';
import {
  salvarLancamentoMiudos,
  excluirMiudosPorGtin,
  listarMiudos,
  listarMiudosPorDataCadastro,
} from '../db/repositorios/desossaMiudos';
import { createDesossa, createMiudos } from '../api/dataApi';
import { useApp } from '../context/AppContext';
import { useBattery } from '../hooks/useBattery';
import Icone from './Icone';
import PesagemCameraScanner from './PesagemCameraScanner';

interface LancamentoDesossaMiudosScreenProps {
  mudarTela: (tela: Screen) => void;
  /**
   * Lançamento de produção: NÃO exige pedido. Os filtros de pedido são
   * ignorados de propósito — o código exibido é o ddmmyy do dia e o cliente
   * é sempre 000001.
   */
  codigoFiltro?: string | null;
  codClienteFiltro?: string | null;
  dataFiltro?: string | null;
}

interface RegistroLancamento {
  codigo: string;
  etiqueta: {
    CODPRODUTO: string;
    QTDE: number;
    PESOKG: number;
    DATAPRODUCAO: string;
    LOTE: string;
  };
  produtoNome: string;
  codigoProduto: string;
  dataHora: string;
  codigoLancamento: number;
}

type ModoTabela = 'desossa' | 'miudos';
type ModoEntrada = 'manual' | 'scanner';
type ModoScanner = 'ler' | 'digitar';

type ErroLancamento = { mensagem: string } | null;

const BEEP_SCANNER =
  'data:audio/wav;base64,UklGRiQFAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAFAAAAAGkWiSLPHvEMI/VR4h/d7+fL/aoUDSLPH/gOQveP4+rcX+aY+9YScCGwIPAQavnp5Njc6eRq+fAQsCBwIdYSmPtf5urcj+NC9/gOzx8NIqoUy/3v5x/dUeIj9fEMzx6JImkWAACX6XfdMeEP890Krx3hIhEYNQJW6/PdMeAI8b4IcRwWI6EZaAQq7ZDeUN8Q75YGFxsoIxcblgYQ71DfkN4q7WgEoRkWI3EcvggI8THg891W6zUCERjhIq8d3QoP8zHhd92X6QAAaRaJIs8e8Qwj9VHiH93v58v9qhQNIs8f+A5C94/j6txf5pj71hJwIbAg8BBq+enk2Nzp5Gr58BCwIHAh1hKY+1/m6tyP40L3+A7PHw0iqhTL/e/nH91R4iP18QzPHokiaRYAAJfpd90x4Q/z3QqvHeEiERg1Albr890x4AjxvghxHBYjoRloBCrtkN5Q3xDvlgYXGygjFxuWBhDvUN+Q3irtaAShGRYjcRy+CAjxMeDz3VbrNQIRGOEirx3dCg/zMeF33ZfpAABpFokizx7xDCP1UeIf3e/ny/2qFA0izx/4DkL3j+Pq3F/mmPvWEnAhsCDwEGr56eTY3OnkavnwELAgcCHWEpj7X+bq3I/jQvf4Ds8fDSKqFMv97+cf3VHiI/XxDM8eiSJpFgAAl+l33THhD/PdCq8d4SIRGDUCVuvz3THgCPG+CHEcFiOhGWgEKu2Q3lDfEO+WBhcbKCMXG5YGEO9Q35DeKu1oBKEZFiNxHL4ICPEx4PPdVus1AhEY4SKvHd0KD/Mx4Xfdl+kAAGkWiSLPHvEMI/VR4h/d7+fL/aoUDSLPH/gOQveP4+rcX+aY+9YScCGwIPAQavnp5Njc6eRq+fAQsCBwIdYSmPtf5urcj+NC9/gOzx8NIg==';

const formatarPeso = (valor: number) => `${valor.toFixed(2).replace('.', ',')} kg`;

/** Dígitos do valor padrão do campo "Peso (kg)" ("0,00" -> "000"). */
const PESO_DIGITOS_PADRAO = '000';

/** Valor padrão exibido no campo "Qtde" ao abrir a tela e após gravar. */
const QTDE_PADRAO = 1;

/** Valor padrão do campo "Lote" ("000000"). */
const LOTE_PADRAO = '000000';

/** Limite de dígitos do peso (99999,99 kg). */
const MAX_DIGITOS_PESO = 7;

/**
 * Formata o buffer de dígitos do campo "Peso (kg)": os dois últimos dígitos
 * são as casas decimais e os zeros à esquerda do inteiro são omitidos
 * (ex.: "000" -> "0,00"; "000150" -> "1,50"; "0001502" -> "15,02").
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
  return limpo.length > MAX_DIGITOS_PESO
    ? limpo.slice(-MAX_DIGITOS_PESO)
    : limpo;
};

const parseNumeroBR = (valor: string) => parseFloat(valor.replace(',', '.')) || 0;

/** Gera um GTINFRIGO único (20 dígitos, padrão de etiqueta da balança). */
const gerarGtinFrigoUnico = (
  codProduto: string,
  qtde: number,
  peso: number,
  dataProducaoISO: string,
) => {
  const qtdeStr = String(qtde).padStart(2, '0');
  const pesoStr = String(Math.round(peso * 100)).padStart(4, '0');
  const producao = extrairDiaMesDeISO(dataProducaoISO);
  const aleatorio = String(Math.floor(1000 + Math.random() * 9000));
  const codigo = `${codProduto}${qtdeStr}${pesoStr}${producao}${aleatorio}`;
  const existentes = new Set(
    listarDesossa(10000)
      .concat(listarMiudos(10000))
      .map((e: { GTINFRIGO?: string | null }) => e.GTINFRIGO)
      .filter(Boolean),
  );
  for (let tentativa = 0; tentativa < 100; tentativa += 1) {
    if (!existentes.has(codigo)) return codigo;
    // Tenta um novo aleatório em caso de colisão.
    const novoAleatorio = String(Math.floor(1000 + Math.random() * 9000));
    return `${codProduto}${qtdeStr}${pesoStr}${producao}${novoAleatorio}`;
  }
  throw new Error('Não foi possível gerar um código único. Tente novamente.');
};

const LancamentoDesossaMiudosScreen: React.FC<LancamentoDesossaMiudosScreenProps> = ({
  mudarTela,
}) => {
  const { rotulo: rotuloBateria } = useBattery();
  const { tabelaLancamento, recarregarBanco, versaoBanco } = useApp();
  const [inicioLancamento] = useState(() => {
    const agora = new Date();
    return `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
  });

  // Entrada de produção: NÃO depende de pedido. O código é o ddmmyy do dia
  // e o cliente é sempre 000001.
  // A data de cadastro é estado (e não uma constante do render) para que a
  // tela mude de dia sozinha: ao virar o dia, os lançamentos do dia anterior
  // somem da lista.
  const [dataCadastroISO, setDataCadastroISO] = useState(() => obterDataLocalISO());
  const codigo = formatarDDMMYY(dataCadastroISO);
  const codCliente = '000001';
  const data = formatarDataISO(dataCadastroISO);

  // Toggle DESSOA / MIÚDOS — escolhe a tabela de destino (vem da Config. Geral).
  const [modoTabela, setModoTabela] = useState<ModoTabela>(tabelaLancamento);
  // Modo de entrada: manual (digitação) ou scanner (câmera GTIN-13).
  const [modoEntrada, setModoEntrada] = useState<ModoEntrada>('manual');
  // No modo scanner: 'ler' (câmera) ou 'digitar' (teclado).
  const [modoScanner, setModoScanner] = useState<ModoScanner>('ler');

  const [salvando, setSalvando] = useState(false);
  const [erroLancamento, setErroLancamento] = useState<ErroLancamento>(null);
  const [dataProducaoISO, setDataProducaoISO] = useState(() => obterDataLocalISO());

  // --- Estados do formulário manual ---
  const [codigoProdutoDigitado, setCodigoProdutoDigitado] = useState('');
  const [produtoNomeEncontrado, setProdutoNomeEncontrado] = useState('');
  const [quantidade, setQuantidade] = useState(QTDE_PADRAO);
  const [pesoDigitos, setPesoDigitos] = useState(PESO_DIGITOS_PADRAO);
  const [lote, setLote] = useState(LOTE_PADRAO);
  const pesoTexto = formatarPesoCampo(pesoDigitos);
  const peso = parseNumeroBR(pesoTexto);
  /**
   * O botão PESAR só pode ser acionado com quantidade e peso maiores que
   * zero — nunca um lançamento com valor zero/negativo.
   */
  const podePesar = quantidade > 0 && peso > 0;

  // Estados para busca de produtos (dropdown manual)
  const [mostrarBuscaProdutos, setMostrarBuscaProdutos] = useState(false);
  const [termoBuscaProduto, setTermoBuscaProduto] = useState('');
  const [produtosEncontrados, setProdutosEncontrados] = useState<
    Array<{ CODIGO: string; PRODUTO: string }>
  >([]);
  const [buscandoProdutos, setBuscandoProdutos] = useState(false);

  // --- Estados do scanner GTIN-13 ---
  const [codigoDigitado, setCodigoDigitado] = useState('');
  const [scannerAtivo, setScannerAtivo] = useState(false);
  const [produtoGtin, setProdutoGtin] = useState<{
    CODIGO: string;
    PRODUTO: string | null;
    CODBARRA: string | null;
  } | null>(null);
  const [statusLeitura, setStatusLeitura] = useState<'aguardando' | 'lendo' | 'lido' | 'invalido'>(
    'aguardando',
  );
  const [codigoLido, setCodigoLido] = useState('');

  const [registros, setRegistros] = useState<RegistroLancamento[]>([]);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const scannerAtivoRef = useRef(false);
  const processandoScannerRef = useRef(false);
  const codigosVisiveisRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const playerBeep = useAudioPlayer(BEEP_SCANNER);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' });
  }, []);

  // Vira o dia com o app aberto: a data de cadastro acompanha o relógio e a
  // lista passa a mostrar somente os lançamentos do dia atual.
  useEffect(() => {
    const intervalo = setInterval(() => {
      const hoje = obterDataLocalISO();
      setDataCadastroISO((atual) => (atual === hoje ? atual : hoje));
    }, 30_000);
    return () => clearInterval(intervalo);
  }, []);

  // A tabela escolhida nas Config. Gerais é carregada do banco de forma
  // assíncrona (o AppContext só lê a config depois de abrir o banco): sem
  // esta sincronia, a tela abriria sempre no padrão 'desossa' e ignoraria a
  // marcação salva.
  useEffect(() => {
    setModoTabela((atual) => (atual === tabelaLancamento ? atual : tabelaLancamento));
  }, [tabelaLancamento]);

  useEffect(() => {
    return () => {
      scannerAtivoRef.current = false;
      processandoScannerRef.current = false;
      limparCodigosVisiveis();
      timers.current.forEach(clearTimeout);
    };
  }, []);

  // Carrega os lançamentos já gravados na tabela ativa. REGRA: só entram na
  // lista os lançamentos cadastrados na data atual — os de outras datas somem.
  // Também recarrega quando 'versaoBanco' muda (após salvar, o AppContext
  // incrementa a versão, causando esta recarga automática).
  useEffect(() => {
    const lancamentos =
      modoTabela === 'desossa'
        ? listarDesossaPorDataCadastro(dataCadastroISO)
        : listarMiudosPorDataCadastro(dataCadastroISO);
    const novosRegistros: RegistroLancamento[] = [];
    for (const e of lancamentos) {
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
        LOTE: e.LOTE ?? LOTE_PADRAO,
      };
      const produto = buscarProdutoPorCodigo(codProduto);
      const dataHora = e.DATAEMISSAO
        ? `${e.DATAEMISSAO}${e.HORA ? ' ' + e.HORA : ''}`
        : '';
      novosRegistros.push({
        codigo: e.GTINFRIGO ?? '',
        etiqueta,
        produtoNome: produto?.PRODUTO ?? codProduto,
        codigoProduto: codProduto,
        dataHora,
        codigoLancamento: e.CODIGO ?? 0,
      });
    }
    setRegistros(novosRegistros);
  }, [modoTabela, dataCadastroISO, versaoBanco]);

  // Nota: A API de desossa/miudos é chamada apenas para criar novos lançamentos
          // (createDesossa/createMiudos). Os dados são carregados localmente via
          // listarDesossaPorDataCadastro/listarMiudosPorDataCadastro que leem do SQLite
          // com filtro por DATAATUAL (data local de cadastro). Não há necessidade de
          // sincronização bidirecional de lançamentos na tela - apenas para embarques.
          // A sincronização real acontece via outbox e flushQueue (ver AppContext).

  const limparCodigosVisiveis = () => {
    codigosVisiveisRef.current.forEach(clearTimeout);
    codigosVisiveisRef.current.clear();
  };

  const pararScanner = () => {
    scannerAtivoRef.current = false;
    processandoScannerRef.current = false;
    limparCodigosVisiveis();
    setScannerAtivo(false);
    setStatusLeitura('aguardando');
  };

  // --- Busca de produtos (manual) ---

  /**
   * Resolve o nome do produto a partir do código digitado.
   * Tenta o código exato e, se não achar, o mesmo código ignorando os zeros
   * à esquerda ('11' encontra '000011'). O que é GRAVADO continua sendo
   * exatamente o texto digitado no campo — a busca só resolve o nome.
   */
  const buscarProduto = (cod: string) => {
    const produto = buscarProdutoPorCodigo(cod) ?? buscarProdutoPorCodigoNormalizado(cod);
    if (produto) {
      setProdutoNomeEncontrado(produto.PRODUTO ?? '');
    } else {
      setProdutoNomeEncontrado('Produto não encontrado');
    }
  };

  const buscarProdutosLista = (termo: string) => {
    if (!termo.trim()) {
      setProdutosEncontrados([]);
      return;
    }
    setBuscandoProdutos(true);
    const resultados = buscarProdutos(termo, 50);
    setProdutosEncontrados(
      resultados.map((p) => ({ CODIGO: p.CODIGO, PRODUTO: p.PRODUTO ?? '' })),
    );
    setBuscandoProdutos(false);
  };

  const selecionarProduto = (produto: { CODIGO: string; PRODUTO: string }) => {
    setCodigoProdutoDigitado(produto.CODIGO);
    setProdutoNomeEncontrado(produto.PRODUTO);
    setMostrarBuscaProdutos(false);
    setTermoBuscaProduto('');
    setProdutosEncontrados([]);
  };

  // --- Scanner GTIN-13 ---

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
        processarCodigoGtin(codigoNormalizado);
      } catch (erro: unknown) {
        const mensagem = erro instanceof Error ? erro.message : 'Erro inesperado ao processar a leitura';
        setErroLancamento({ mensagem });
        setStatusLeitura('invalido');
      } finally {
        processandoScannerRef.current = false;
      }
    }

    const timerSaida = setTimeout(() => {
      codigosVisiveisRef.current.delete(codigoNormalizado);
    }, 1000);
    codigosVisiveisRef.current.set(codigoNormalizado, timerSaida);
  };

  /**
   * Processa um GTIN-13 lido pelo scanner: procura o produto por CODBARRA
   * e o deixa pronto para lançamento (usuário digita peso e quantidade).
   * Entrada de produção — NÃO exige pedido.
   */
  const processarCodigoGtin = (gtin: string) => {
    const produto = buscarProdutoPorCodigoBarra(gtin);
    if (!produto) {
      setErroLancamento({ mensagem: `Produto não encontrado para o GTIN ${gtin}` });
      setStatusLeitura('invalido');
      return;
    }

    setErroLancamento(null);
    setStatusLeitura('lido');
    setCodigoLido(gtin);
    setProdutoGtin({
      CODIGO: produto.CODIGO,
      PRODUTO: produto.PRODUTO ?? null,
      CODBARRA: produto.CODBARRA ?? null,
    });
    setProdutoNomeEncontrado(produto.PRODUTO ?? produto.CODIGO);
    setCodigoProdutoDigitado(produto.CODIGO);
    setModoEntrada('manual'); // depois de localizar o produto, entra no modo manual de peso/qtde
    pararScanner();

    const agora = new Date();
    const dataHora = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
    // Não adiciona à lista ainda — só localiza o produto. O usuário preenche peso/qtde e salva.
  };

  const submeterCodigoDigitado = () => {
    if (!codigoDigitado) return;
    setErroLancamento(null);
    processarCodigoGtin(codigoDigitado);
    setCodigoDigitado('');
  };

  const digitarCodigo = (valor: string) => {
    setCodigoDigitado(valor.replace(/\D/g, ''));
    if (statusLeitura === 'invalido') {
      setStatusLeitura('aguardando');
      setErroLancamento(null);
    }
  };

  const iniciarScanner = () => {
    if (modoScanner !== 'ler') return;
    limparCodigosVisiveis();
    scannerAtivoRef.current = true;
    setScannerAtivo(true);
    setErroLancamento(null);
    setStatusLeitura('lendo');
  };

  const ativarDigitacao = () => {
    pararScanner();
    setModoScanner('digitar');
  };

  const tratarErroScanner = (mensagem: string) => {
    setErroLancamento({ mensagem });
    setStatusLeitura('invalido');
  };

  // --- Salvamento ---

  /**
   * Digitação progressiva do peso: cada dígito digitado entra pela direita e
   * os dígitos anteriores deslizam para a esquerda — "0,00" + 1 -> "0,01",
   * + 5 -> "0,15", + 0 -> "1,50", + 2 -> "15,02". O backspace desfaz o
   * último dígito digitado.
   */
  const digitarPeso = (texto: string) => {
    if (texto.length > pesoTexto.length) {
      setPesoDigitos(normalizarDigitosPeso(texto.replace(/\D/g, '')));
      return;
    }
    if (texto.length < pesoTexto.length) {
      setPesoDigitos(normalizarDigitosPeso(pesoDigitos.slice(0, -1)));
    }
  };

  const processarLancamento = () => {
    if (!codigoProdutoDigitado) {
      setErroLancamento({ mensagem: 'Informe o código do produto' });
      return;
    }
    if (quantidade <= 0) {
      setErroLancamento({ mensagem: 'Qtde deve ser maior que zero' });
      return;
    }
    if (peso <= 0) {
      setErroLancamento({ mensagem: 'Peso deve ser maior que zero' });
      return;
    }
    // REGRA DE NEGOCIO: desossa/miúdos são entradas de produção e NÃO
    // exigem pedido selecionado. A data gravada é sempre a data atual.
    const codigoProduto = codigoProdutoDigitado.trim();
    if (codigoProduto.length > 6) {
      setErroLancamento({ mensagem: 'Código do produto deve ter no máximo 6 caracteres' });
      return;
    }

    setSalvando(true);
    setErroLancamento(null);

    const codProdutoInt = parseInt(codigoProduto, 10) || 0;
    const gtinFrigo = gerarGtinFrigoUnico(
      codigoProduto,
      quantidade,
      peso,
      dataProducaoISO,
    );

    try {
      const dados = {
        // O código gravado é EXATAMENTE o que está no campo "Código do Produto".
        codigoProduto,
        dataEmissao: dataCadastroISO,
        dataAtual: dataCadastroISO,
        qtde: quantidade,
        pesoKg: peso,
        gtinFrigo,
        codProdutoInt,
        lote: lote || LOTE_PADRAO,
      };

      let codigoGerado: number;
      if (modoTabela === 'desossa') {
        codigoGerado = salvarLancamentoDesossa(dados);
      } else {
        codigoGerado = salvarLancamentoMiudos(dados);
      }

      const agora = new Date();
      const dataHora = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
      setDataProducaoISO(dataProducaoISO);

      const novoRegistro: RegistroLancamento = {
        codigo: gtinFrigo,
        etiqueta: {
          CODPRODUTO: codigoProduto,
          QTDE: quantidade,
          PESOKG: peso,
          DATAPRODUCAO: dataProducaoISO,
          LOTE: lote,
        },
        produtoNome: produtoNomeEncontrado || codigoProduto,
        codigoProduto,
        dataHora,
        codigoLancamento: codigoGerado,
      };

      setRegistros((prev) => [novoRegistro, ...prev]);

      // Envia para a API também (offline-first: local já salvo, API em segundo plano)
      const apiData = {
        dataEmissao: dataCadastroISO,
        dataAtual: dataCadastroISO,
        codigoProduto,
        qtdePc: quantidade,
        qtdeKg: peso,
        qtdeCx: 1,
        gtinFrigo,
        codProduto: codProdutoInt,
        status: 'N',
        tipo: 1,
        marca: '1',
        lote,
        estoque: 0,
        conciliado: 0,
        unidNeg: '000001',
        usuario: null,
        turno: 1,
        lancamento: 'M',
        hora: agora.toLocaleTimeString('pt-BR'),
        dataAlterou: null,
        horaAlterou: null,
        qtdeKgAnt: null,
        codContrato: null,
        unitario: null,
        valor: null,
      };

      if (modoTabela === 'desossa') {
        createDesossa(apiData).catch(() => { /* offline, outbox vai sincronizar */ });
      } else {
        createMiudos(apiData).catch(() => { /* offline, outbox vai sincronizar */ });
      }

      // Limpa campos do formulário.
      // REGRA DE NEGOCIO: o campo "Código do Produto" NÃO é limpo — ele
      // permanece com o mesmo código para o usuário registrar outro
      // lançamento do mesmo produto; só ele altera o valor, se precisar.
      setProdutoGtin(null);
      setQuantidade(QTDE_PADRAO);
      setPesoDigitos(PESO_DIGITOS_PADRAO);
      setLote(LOTE_PADRAO);
      setCodigoDigitado('');
      setStatusLeitura('aguardando');
      setCodigoLido('');

      // Força recarga dos dados nas telas (Home, etc.)
      recarregarBanco();

      const t = setTimeout(() => setSalvando(false), 1500);
      timers.current.push(t);
    } catch (e) {
      setSalvando(false);
      setErroLancamento({
        mensagem: e instanceof Error ? e.message : 'Erro ao salvar lançamento',
      });
    }
  };

  const removerRegistro = (registro: RegistroLancamento) => {
    if (modoTabela === 'desossa') {
      excluirDesossaPorGtin(registro.codigo);
    } else {
      excluirMiudosPorGtin(registro.codigo);
    }
    setRegistros((prev) => prev.filter((r) => r.codigo !== registro.codigo));
  };

  const confirmarRemoverRegistro = (registro: RegistroLancamento) => {
    Alert.alert(
      'Excluir lançamento',
      `Excluir o lançamento de ${formatarPeso(registro.etiqueta.PESOKG)} (${registro.produtoNome})?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Excluir', style: 'destructive', onPress: () => removerRegistro(registro) },
      ],
      { cancelable: true },
    );
  };

  return (
    <View className="flex-1 px-4 flex flex-col relative">
      <View className="flex flex-row items-center justify-between mb-4 shrink-0">
        <View className="flex flex-row items-center">
          <Pressable onPress={() => mudarTela('home')} className="mr-3 p-1" hitSlop={8}>
            <Icone nome="arrow-left" tamanho={18} cor="#4b5563" />
          </Pressable>
          <Text className="text-sm font-bold text-gray-800">LANÇAMENTO</Text>
        </View>
        <Text className="text-xs text-gray-500">
          <Icone nome="battery-full" tamanho={12} cor="#6b7280" /> {rotuloBateria}
        </Text>
      </View>

      <View className="mb-4 border-b border-gray-300 pb-2 shrink-0">
        <Text className="text-gray-800 font-bold text-xs">📅 Início lançamento - {inicioLancamento}</Text>
        <Text className="text-[10px] text-gray-500 mt-1">
          Código: <Text className="font-bold text-gray-700">{codigo || '—'}</Text> · CodCliente:{' '}
          <Text className="font-bold text-gray-700">{codCliente || '—'}</Text> · Data:{' '}
          <Text className="font-bold text-gray-700">{data || '—'}</Text>
        </Text>
      </View>

      {/* Modo de entrada: Manual / Scanner — permanece na tela */}
      <View className="bg-white border border-gray-300 rounded-md p-2 mb-4 shrink-0">
        <Text className="text-gray-800 font-bold text-xs mb-2">Entrada</Text>
        <View className="flex-row bg-gray-200 rounded-md p-1">
          <Pressable
            onPress={() => {
              pararScanner();
              setModoEntrada('manual');
            }}
            disabled={modoEntrada === 'manual'}
            className={`flex-1 py-2 rounded-md items-center justify-center ${
              modoEntrada === 'manual'
                ? 'bg-blue-500 shadow-sm'
                : 'bg-transparent'
            }`}
          >
            <Text className={`text-xs font-bold uppercase ${
              modoEntrada === 'manual' ? 'text-white' : 'text-gray-600'
            }`}>
              Manual
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              pararScanner();
              setModoEntrada('scanner');
              setModoScanner('ler');
            }}
            disabled={modoEntrada === 'scanner'}
            className={`flex-1 py-2 rounded-md items-center justify-center ${
              modoEntrada === 'scanner'
                ? 'bg-blue-500 shadow-sm'
                : 'bg-transparent'
            }`}
          >
            <Text className={`text-xs font-bold uppercase ${
              modoEntrada === 'scanner' ? 'text-white' : 'text-gray-600'
            }`}>
              Scanner GTIN-13
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Formulário de lançamento */}
      <View className="bg-white border border-gray-300 p-4 rounded-md mb-4 shrink-0">

        {/* Linha Produto: rótulo + nome à direita na mesma linha */}
        <View className="mb-3 flex-row items-baseline gap-2">
          <Text className="text-xs font-bold text-gray-700">Produto</Text>
          <Text className="text-sm text-gray-600" numberOfLines={2}>
            {produtoNomeEncontrado || '—'}
          </Text>
        </View>

        {/* Linha Código do Produto (esquerda) + Lote (direita) */}
        <View className="mb-3 flex-row items-end gap-4">
          <View className="relative flex-1">
            <Text className="text-xs font-bold text-gray-700 mb-1">Código do Produto</Text>
            <View className="relative w-full">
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
          </View>

          <View className="flex-shrink-0">
            <Text className="text-xs font-bold text-gray-700 mb-1">Lote</Text>
            <TextInput
              value={lote}
              onChangeText={(val) => {
                const limpo = val.replace(/\D/g, '').slice(0, 20);
                setLote(limpo.padStart(6, '0'));
              }}
              placeholder="000000"
              placeholderTextColor="#9ca3af"
              className="w-[120px] border border-gray-300 rounded p-2 text-sm bg-white text-gray-900 text-center font-mono"
              keyboardType="number-pad"
            />
          </View>
        </View>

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

        {/* Scanner GTIN-13 (apenas no modo scanner) */}
        {modoEntrada === 'scanner' && (
          <View className="mb-4 bg-[#6A8296] rounded-md p-3 flex flex-col gap-2">
            <Text className="text-white font-medium text-xs">
              Entrada por GTIN-13 (código de barras) — {modoScanner === 'ler'
                ? 'leitura pelo scanner'
                : 'lançamento por código digitado (botão Localizar)'}
            </Text>
            <View className="flex flex-row items-center justify-between bg-white rounded p-2 border border-gray-300 gap-2">
              {statusLeitura === 'aguardando' && (
                <Text className="text-gray-500 text-xs mr-2 flex-1" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
                  Aguardando leitura GTIN-13...
                </Text>
              )}
              {statusLeitura === 'lendo' && (
                <Text className="text-yellow-600 text-xs mr-2" style={{ fontFamily: 'monospace' }}>
                  Lendo código de barras...
                </Text>
              )}
              {statusLeitura === 'invalido' && (
                <Text className="text-red-600 text-xs mr-2 flex-1" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
                  {erroLancamento?.mensagem ?? 'GTIN-13 inválido'}
                </Text>
              )}
              {statusLeitura === 'lido' && (
                <Text className="text-green-600 text-xs mr-2 flex-1" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
                  <Text className="font-bold">{codigoLido}</Text>
                </Text>
              )}
              {modoScanner === 'ler' && (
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
            {modoScanner === 'ler' && scannerAtivo && (
              <PesagemCameraScanner
                ativo={scannerAtivo}
                onCodigoLido={receberCodigoScanner}
                onErro={tratarErroScanner}
                onFallbackManual={ativarDigitacao}
              />
            )}
            {modoScanner === 'digitar' && (
              <TextInput
                keyboardType="number-pad"
                returnKeyType="go"
                blurOnSubmit={false}
                autoFocus
                value={codigoDigitado}
                onChangeText={digitarCodigo}
                onSubmitEditing={submeterCodigoDigitado}
                placeholder="Digite o GTIN-13 e pressione Localizar"
                placeholderTextColor="#9ca3af"
                className="w-full border border-gray-300 rounded px-2 py-1.5 text-xs bg-white text-gray-900"
                style={{ fontFamily: 'monospace' }}
              />
            )}
            {modoScanner === 'digitar' && (
              <Pressable
                onPress={submeterCodigoDigitado}
                disabled={!codigoDigitado}
                className="bg-[#1F3B56] active:bg-gray-800 py-1.5 rounded-md text-xs"
              >
                <Text className="text-white font-bold uppercase text-center text-[10px]">
                  Localizar
                </Text>
              </Pressable>
            )}
          </View>
        )}

        {produtoGtin && (
          <View className="bg-green-50 border border-green-200 rounded p-2 mb-3">
            <Text className="text-xs font-bold text-green-800 mb-1">
              <Icone nome="info-circle" tamanho={12} cor="#16a34a" />{' '}
              Produto localizado: {produtoGtin.CODIGO} - {produtoGtin.PRODUTO ?? produtoGtin.CODIGO}
            </Text>
          </View>
        )}

        {/* Lançamento Quantidade e Peso — Qtde (metade), Peso (kg) e botão PESAR */}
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

          {/* Botão PESAR — metade da largura original (75% -> 37,5%) */}
          <Pressable
            onPress={processarLancamento}
            disabled={salvando || !podePesar}
            className={`w-[37.5%] py-3 rounded-md ${salvando ? 'bg-green-600' : podePesar ? 'bg-[#1F3B56] active:bg-gray-800' : 'bg-gray-400'}`}
          >
            <Text className="text-white font-bold uppercase text-sm text-center">
              {salvando ? '✓ Salvo com Sucesso' : 'PESAR'}
            </Text>
          </Pressable>
        </View>

        {erroLancamento && (
          <View className="bg-red-50 border border-red-200 rounded p-2 mb-3">
            <Text className="text-red-700 text-xs">{erroLancamento.mensagem}</Text>
          </View>
        )}
      </View>

      {/* Lista de lançamentos — área rolável da tela */}
      <ScrollView
        className="flex-1 min-h-0 mb-4 pb-20"
        contentContainerClassName="gap-2"
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {registros.length === 0 ? (
          <Text className="text-gray-400 text-sm text-center py-8">Nenhum lançamento</Text>
        ) : (
          registros.map((registro, index) => (
            <View
              key={`${registro.codigo}-${index}`}
              className="bg-white border border-blue-200 rounded-md p-3 flex flex-row justify-between items-center"
            >
              <View className="flex-1 flex-row items-center gap-4">
                <View className="items-center min-w-[80px]">
                  <Text className="text-xs font-bold text-gray-800 text-center" numberOfLines={1} style={{ fontFamily: 'monospace' }}>
                    {registro.codigo}
                  </Text>
                  <Text className="text-[10px] text-gray-500">Código</Text>
                </View>
                <View className="items-center min-w-[80px] flex-1">
                  <Text className="text-xs font-bold text-gray-900 text-center" numberOfLines={1}>
                    {registro.produtoNome}
                  </Text>
                  <Text className="text-[10px] text-gray-500">Produto</Text>
                </View>
                <View className="items-center">
                  <Text className="text-xs font-bold text-gray-800 text-center font-mono">
                    {registro.etiqueta.LOTE}
                  </Text>
                  <Text className="text-[10px] text-gray-500">Lote</Text>
                </View>
                <View className="items-center">
                  <Text className="text-xs font-bold text-gray-800">{registro.etiqueta.QTDE}</Text>
                  <Text className="text-[10px] text-gray-500">QTDE</Text>
                </View>
                <View className="items-center">
                  <Text className="text-xs font-bold text-gray-800">{formatarPeso(registro.etiqueta.PESOKG)}</Text>
                  <Text className="text-[10px] text-gray-500">KG</Text>
                </View>
              </View>
              <Pressable
                onPress={() => confirmarRemoverRegistro(registro)}
                className="p-2 active:bg-red-50 rounded"
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`Excluir lançamento de ${formatarPeso(registro.etiqueta.PESOKG)} de ${registro.produtoNome}`}
                accessibilityHint="Remove o lançamento da lista e cancela o envio ao servidor"
              >
                <Icone nome="trash-alt" tamanho={16} cor="#dc2626" />
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>

      {/* Botão Finalizar Lançamento — fixo no rodapé acima do menu do Android */}
      <Pressable
        onPress={() => {
          pararScanner();
          mudarTela('home');
        }}
        className="absolute bottom-4 left-4 right-4 bg-[#1F3B56] active:bg-gray-800 py-3 rounded-md shrink-0 z-10"
      >
        <Text className="text-white font-bold uppercase text-sm text-center">
          Finalizar Lançamento
        </Text>
      </Pressable>
    </View>
  );
};

export default LancamentoDesossaMiudosScreen;
