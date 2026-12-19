import React, { useEffect, useRef, useState } from 'react';
import { Screen } from '../types';
import { interpretarEtiquetaBalanca, type EtiquetaBalanca } from '../utils/etiquetaBalanca';
import { formatarDataISO } from '../utils/datasProducao';
import { buscarProdutoPorCodigo } from '../db/repositorios/produtos';
import { salvarPesagemEmbarque, excluirEmbarquePorGtin, listarEmbarquesPorNome } from '../db/repositorios/embarques';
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

const JANELA_SAIDA_CODIGO_MS = 1000;

const PesagemScreen: React.FC<PesagemScreenProps> = ({ mudarTela, autoScanner, codigoFiltro, codClienteFiltro, dataFiltro }) => {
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
      const produto = buscarProdutoPorCodigo(e.CODIGOPRODUTO ?? '');
      const dataHora = e.DATAEMISSAO
        ? `${e.DATAEMISSAO}${e.HORA ? ' ' + e.HORA : ''}`
        : '';
      novosRegistros.push({
        codigo: e.GTINFRIGO ?? '',
        etiqueta,
        produtoNome: produto?.PRODUTO ?? etiqueta.CODPRODUTO,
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
        produtoNome: produto?.PRODUTO ?? etiqueta.CODPRODUTO,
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
    if (
      !window.confirm(
        `Excluir a pesagem de ${formatarPeso(registro.etiqueta.PESOKG)} (${registro.produtoNome})?`,
      )
    ) {
      return;
    }
    removerRegistro(registro);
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

  // Confirma o código digitado (modo scanner manual)
  const submeterCodigoDigitado = (evento: React.FormEvent) => {
    evento.preventDefault();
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
    <div id="tela-pesagem" className="px-4 flex flex-col h-full">
      <div className="flex items-center justify-between mb-4 shrink-0">
        <div className="flex items-center">
          <button
            onClick={() => {
              pararScanner();
              mudarTela('home');
            }}
            className="text-gray-600 mr-3 text-lg"
          >
            <i className="fas fa-arrow-left"></i>
          </button>
          <h2 className="text-sm font-bold text-gray-800">PESAGEM</h2>
        </div>
        <span className="text-xs text-gray-500">
          <i className="fas fa-battery-full"></i> 100%
        </span>
      </div>

      <div className="mb-4 border-b border-gray-300 pb-2 shrink-0">
        <p className="text-gray-800 font-bold text-xs">📅 Início pesagem - {inicioPesagem}</p>
        <p className="text-[10px] text-gray-500 mt-1">
          Código: <span className="font-bold text-gray-700">{codigo || '—'}</span> · CodCliente: <span className="font-bold text-gray-700">{codCliente || '—'}</span> · Data: <span className="font-bold text-gray-700">{data || '—'}</span>
        </p>
      </div>

      {/* Leitura por Código de Barras */}
      <div className="bg-[#6A8296] rounded-md p-3 mb-4 flex flex-col gap-2 shadow-sm shrink-0">
        <p className="text-white font-medium text-xs">
          Entrada por Código de Barras (etiqueta da balança) —{' '}
          {modoEntrada === 'ler' ? 'leitura pelo scanner' : 'lançamento por código digitado (botão Pesar)'}
        </p>
        <div className="flex items-center justify-between bg-white rounded p-2 border border-gray-300 gap-2">
          {statusLeitura === 'aguardando' && (
            <span className="text-gray-500 font-mono text-xs truncate mr-2">Aguardando...</span>
          )}
          {statusLeitura === 'lendo' && (
            <span className="text-yellow-600 font-mono text-xs mr-2">Lendo código...</span>
          )}
          {statusLeitura === 'invalido' && (
            <span className="text-red-600 font-mono text-xs mr-2 truncate">
              {erroPesagem?.mensagem ?? 'Código inválido — não é etiqueta da balança'}
            </span>
          )}
          {statusLeitura === 'lido' && (
            <span className="text-green-600 font-mono text-xs mr-2 truncate">
              <span className="font-bold">{codigoLido}</span> | {formatarPeso(ultimaLeitura?.etiqueta.PESOKG ?? 0)}
            </span>
          )}
          {modoEntrada === 'ler' && (
            <button
              type="button"
              onClick={scannerAtivo ? pararScanner : iniciarScanner}
              className="bg-[#1F3B56] hover:bg-gray-800 text-white px-3 py-1.5 rounded text-[10px] font-bold whitespace-nowrap"
            >
              <i className={`fas ${scannerAtivo ? 'fa-stop' : 'fa-camera'} mr-1`}></i>{' '}
              {scannerAtivo ? 'PARAR' : 'SCANEAR'}
            </button>
          )}
        </div>
        {modoEntrada === 'ler' && scannerAtivo && (
          <PesagemCameraScanner
            ativo={scannerAtivo}
            onCodigoLido={receberCodigoScanner}
            onErro={tratarErroScanner}
            onFallbackManual={ativarLancamentoManual}
          />
        )}
        {modoEntrada === 'lancar' && (
          <form onSubmit={submeterCodigoDigitado}>
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              value={codigoDigitado}
              onChange={(evento) => digitarCodigo(evento.target.value)}
              placeholder="Digite os dígitos da etiqueta e pressione Pesar"
              className="w-full border border-gray-300 rounded px-2 py-1.5 font-mono text-xs focus:outline-none focus:border-[#1F3B56]"
            />
          </form>
        )}
      </div>

      {/* Display Mini */}
      <div className="flex flex-col sm:flex-row justify-between gap-2 mb-4 shrink-0">
        <div className="flex-1 bg-white border border-gray-300 rounded-md p-3 flex flex-col justify-center items-center shadow-sm">
          <span className="text-xs text-gray-500 font-bold w-full text-left mb-1">Display balança</span>
          <span className={`text-2xl font-bold tracking-tighter ${pesoVerde ? 'text-green-600' : 'text-gray-900'}`}>
            {formatarPeso(displayPeso)}
          </span>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-28">
          <button
            onClick={pesar}
            className="bg-[#1F3B56] text-white font-bold py-2 rounded-md uppercase text-[10px] flex-1 sm:flex-none"
          >
            Pesar
          </button>
          <button
            onClick={alternarModoEntrada}
            className="bg-[#1F3B56] hover:bg-gray-800 text-white font-bold py-2 rounded-md uppercase text-[10px] flex-1 sm:flex-none"
          >
            {modoEntrada === 'ler' ? 'Ler' : 'Lançar'}
          </button>
        </div>
      </div>

      {/* Computação das leituras: QTDE / KG / Produto e, abaixo, o Pedido */}
      <div className="bg-white border border-gray-300 rounded-md p-3 mb-4 shadow-sm shrink-0">
        <div className="grid grid-cols-3 gap-2 text-center mb-2">
          <div>
            <p className="text-[10px] text-gray-600">QTDE</p>
            <p className="text-xs font-bold text-gray-800">{qtdePecas}</p>
          </div>
          <div>
            <p className="text-[10px] text-gray-600">KG</p>
            <p className="text-xs font-bold text-gray-800">{formatarPeso(total)}</p>
          </div>
          <div className="overflow-hidden">
            <p className="text-[10px] text-gray-600">Produto</p>
            <p className="text-xs font-bold text-gray-800 truncate">
              {ultimaLeitura ? `${ultimaLeitura.codigoProduto} - ${ultimaLeitura.produtoNome}` : '—'}
            </p>
          </div>
        </div>
        <div className="border-t border-gray-200 pt-2 flex justify-between items-center">
          <p className="text-[10px] text-gray-600 font-bold">Pedido</p>
          <p className="text-xs font-bold text-gray-800 truncate">{codigo || '—'}</p>
        </div>
      </div>

      {/* Resumo */}
      <div className="bg-gray-300 rounded-md p-2 flex justify-between mb-4 shadow-inner shrink-0">
        <div className="text-center">
          <p className="text-[10px] text-gray-600">Pesagens:</p>
          <p className="text-xs font-bold text-gray-800">{registros.length}</p>
        </div>
        <div className="text-center">
          <p className="text-[10px] text-gray-600">Peso médio:</p>
          <p className="text-xs font-bold text-gray-800">{formatarPeso(media)}</p>
        </div>
        <div className="text-center">
          <p className="text-[10px] text-gray-600">Peso total:</p>
          <p className="text-xs font-bold text-gray-800">{formatarPeso(total)}</p>
        </div>
      </div>

      {/* Lista de leituras — área rolável da tela */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2 mb-4">
        {registros.map((registro, index) => (
          <div
            key={`${registro.codigo}-${index}`}
            className="bg-white border border-blue-200 rounded-md p-3 flex justify-between items-center shadow-sm"
          >
            <div className="min-w-0">
              <p className="font-bold text-sm text-gray-900">
                {formatarPeso(registro.etiqueta.PESOKG)}{' '}
                <span className="font-normal text-gray-500 text-xs">
                  {registro.codigoProduto} - {registro.produtoNome}
                </span>
              </p>
              <p className="text-[10px] text-gray-500 font-mono truncate">{registro.codigo}</p>
              <p className="text-[10px] text-gray-500">
                Qtde {registro.etiqueta.QTDE} · Produção {formatarDataISO(registro.etiqueta.DATAPRODUCAO)} · {registro.dataHora}
              </p>
            </div>
            <button
              type="button"
              onClick={() => confirmarRemoverRegistro(registro)}
              className="text-red-600 p-2 hover:bg-red-50 rounded"
              aria-label={`Excluir pesagem de ${formatarPeso(registro.etiqueta.PESOKG)} de ${registro.produtoNome}`}
              title="Excluir"
            >
              <i className="fas fa-trash-alt"></i>
            </button>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => {
          pararScanner();
          mudarTela('home');
        }}
        className="w-full bg-[#1F3B56] hover:bg-gray-800 transition text-white font-bold py-3 rounded-md uppercase text-sm shrink-0"
      >
        Finalizar Pesagem
      </button>
    </div>
  );
};

export default PesagemScreen;
