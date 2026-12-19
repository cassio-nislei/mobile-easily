import React, { useEffect, useRef, useState } from 'react';
import { Screen } from '../types';
import { interpretarEtiquetaBalanca } from '../utils/etiquetaBalanca';
import { extrairDiaMesDeISO, formatarDataISO, obterDataLocalISO } from '../utils/datasProducao';
import { buscarProdutoPorCodigo, buscarProdutos } from '../db/repositorios/produtos';
import {
  salvarPesagemEmbarque,
  excluirEmbarquePorGtin,
  listarEmbarques,
  listarEmbarquesPorNome,
} from '../db/repositorios/embarques';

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

// Layout de largura fixa da etiqueta (utils/etiquetaBalanca):
// código do produto (6) + qtde (2) + peso em centavos (4) + ddmm (4) + aleatório (4)
const CODIGO_PRODUTO_DIGITOS = 6;
const QTDE_MAXIMA_ETIQUETA = 99; // 2 dígitos
const PESO_CENTAVOS_MAXIMO = 9999; // 4 dígitos = 99,99 kg

/** Gera um código válido (padrão de 20 dígitos) para a pesagem manual. */
const gerarCodigoManual = (
  codProduto: string,
  qtde: number,
  peso: number,
  dataProducaoISO: string,
) => {
  if (!new RegExp(`^\\d{1,${CODIGO_PRODUTO_DIGITOS}}$`).test(codProduto)) {
    throw new Error('Código do produto deve conter até 6 dígitos numéricos');
  }
  if (!Number.isInteger(qtde) || qtde < 1 || qtde > QTDE_MAXIMA_ETIQUETA) {
    throw new Error('Quantidade deve ser um número inteiro entre 1 e 99');
  }
  // Valida o valor efetivamente codificado: 0001 = 0,01 kg … 9999 = 99,99 kg
  const pesoCentavos = Math.round(peso * 100);
  if (pesoCentavos < 1 || pesoCentavos > PESO_CENTAVOS_MAXIMO) {
    throw new Error('Peso deve estar entre 0,01 e 99,99 kg');
  }
  const codProdutoEtiqueta = codProduto.padStart(CODIGO_PRODUTO_DIGITOS, '0');
  const qtdeStr = String(qtde).padStart(2, '0');
  const pesoStr = String(pesoCentavos).padStart(4, '0');
  const producao = extrairDiaMesDeISO(dataProducaoISO);
  const aleatorio = String(Math.floor(1000 + Math.random() * 9000));
  return `${codProdutoEtiqueta}${qtdeStr}${pesoStr}${producao}${aleatorio}`;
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
  const [quantidade, setQuantidade] = useState(0);
  const [peso, setPeso] = useState(0);

  // Estados para busca de produtos
  const [mostrarBuscaProdutos, setMostrarBuscaProdutos] = useState(false);
  const [termoBuscaProduto, setTermoBuscaProduto] = useState('');
  const [produtosEncontrados, setProdutosEncontrados] = useState<Array<{CODIGO: string; PRODUTO: string}>>([]);
  const [buscandoProdutos, setBuscandoProdutos] = useState(false);
  const buscaInputRef = useRef<HTMLInputElement>(null);

  const [registros, setRegistros] = useState<RegistroLeitura[]>([]);

  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const buscaContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return () => {
      timers.current.forEach(clearTimeout);
    };
  }, []);

  // Fecha dropdown ao clicar fora
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (buscaContainerRef.current && !buscaContainerRef.current.contains(event.target as Node)) {
        setMostrarBuscaProdutos(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [mostrarBuscaProdutos]);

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
        codigoEmbarque: e.CODIGO ?? 0,
      });
    }
    setRegistros(novosRegistros);
  }, [codigoFiltro]);

  // Busca produto ao digitar código (busca exata por CODIGO)
  const buscarProduto = (cod: string) => {
    const produto = buscarProdutoPorCodigo(cod);
    if (produto) {
      setProdutoNomeEncontrado(produto.PRODUTO ?? '');
    } else {
      setProdutoNomeEncontrado('Produto não encontrado');
    }
  };

  // Busca produtos por termo (para o modal de busca)
  const buscarProdutosLista = (termo: string) => {
    if (!termo.trim()) {
      setProdutosEncontrados([]);
      return;
    }
    setBuscandoProdutos(true);
    const resultados = buscarProdutos(termo, 50);
    setProdutosEncontrados(resultados.map(p => ({ CODIGO: p.CODIGO, PRODUTO: p.PRODUTO ?? '' })));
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

  // Processa o código manual: salva na EMBARQUE
  const processarPesagemManual = () => {
    if (!codigoProdutoDigitado) {
      setErroPesagem({ mensagem: 'Informe o código do produto' });
      return;
    }
    if (quantidade <= 0) {
      setErroPesagem({ mensagem: 'Quantidade deve ser maior que zero' });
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

    // O código precisa caber no campo de 6 dígitos da etiqueta
    const codProduto = codigoProdutoDigitado.trim();
    if (!new RegExp(`^\\d{1,${CODIGO_PRODUTO_DIGITOS}}$`).test(codProduto)) {
      setErroPesagem({ mensagem: 'Código do produto deve conter até 6 dígitos numéricos' });
      return;
    }
    const codProdutoEtiqueta = codProduto.padStart(CODIGO_PRODUTO_DIGITOS, '0');

    setSalvando(true);
    setErroPesagem(null);

    const dataProducaoAtual = obterDataLocalISO();
    const codProdutoInt = parseInt(codProdutoEtiqueta, 10) || 0;

    try {
      const etiquetaCod = gerarCodigoManualUnico(
        codProdutoEtiqueta,
        quantidade,
        peso,
        dataProducaoAtual,
      );
      const codigoEmbarqueGerado = salvarPesagemEmbarque({
        codigoPedido: codigoFiltro,
        dataPedido: dataFiltro,
        codCliente: codClienteFiltro,
        codigoProduto: codProdutoEtiqueta,
        qtde: quantidade,
        pesoKg: peso,
        gtinFrigo: etiquetaCod,
        codProdutoInt,
      });

      // Resolve o nome pelo código normalizado (com e sem zeros à esquerda)
      const produto =
        buscarProdutoPorCodigo(codProduto) ?? buscarProdutoPorCodigo(codProdutoEtiqueta);

      const agora = new Date();
      const dataHora = `${agora.toLocaleDateString('pt-BR')} ${agora.toLocaleTimeString('pt-BR')}`;
      setDataProducaoISO(dataProducaoAtual);

      const novoRegistro: RegistroLeitura = {
        codigo: etiquetaCod,
        etiqueta: {
          CODPRODUTO: codProdutoEtiqueta,
          QTDE: quantidade,
          PESOKG: peso,
          DATAPRODUCAO: dataProducaoAtual,
        },
        produtoNome: produto?.PRODUTO ?? codProdutoEtiqueta,
        codigoProduto: codProdutoEtiqueta,
        dataHora,
        codigoEmbarque: codigoEmbarqueGerado,
      };

      setRegistros((prev) => [novoRegistro, ...prev]);

      // Limpa campos
      setCodigoProdutoDigitado('');
      setProdutoNomeEncontrado('');
      setQuantidade(0);
      setPeso(0);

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
    if (
      !window.confirm(
        `Excluir a pesagem de ${formatarPeso(registro.etiqueta.PESOKG)} (${registro.produtoNome})?`,
      )
    ) {
      return;
    }
    removerRegistro(registro);
  };

  // Como a lista fica com o mais recente no topo, a última leitura é o primeiro item
  const ultimaLeitura = registros.length > 0 ? registros[0] : null;
  const qtdePecas = registros.reduce((soma, r) => soma + r.etiqueta.QTDE, 0);
  const total = registros.reduce((soma, r) => soma + r.etiqueta.PESOKG, 0);
  const media = registros.length > 0 ? total / registros.length : 0;

  // Sem pedido selecionado: mostra tela de solicitação
  if (!codigoFiltro) {
    return (
      <div id="tela-pesagem-manual" className="px-4 flex flex-col h-full items-center justify-center">
        <div className="flex items-center mb-4 border-b border-gray-300 pb-2 w-full">
          <button
            onClick={() => mudarTela('home')}
            className="text-gray-600 mr-4 text-xl"
          >
            <i className="fas fa-arrow-left"></i>
          </button>
          <h2 className="text-lg font-bold text-gray-800">PESAGEM MANUAL</h2>
        </div>

        <div className="bg-white border border-gray-300 rounded-lg p-8 text-center shadow-sm max-w-md w-full">
          <i className="fas fa-exclamation-circle text-4xl text-[#6A8296] mb-4"></i>
          <h3 className="text-lg font-bold text-gray-800 mb-2">Nenhum pedido selecionado</h3>
          <p className="text-gray-600 text-sm mb-6">
            Selecione um pedido na tela inicial para iniciar a pesagem manual.
          </p>
          <button
            onClick={() => mudarTela('home')}
            className="bg-[#1F3B56] hover:bg-gray-800 text-white font-bold py-3 px-6 rounded-md uppercase text-sm"
          >
            Voltar e Selecionar Pedido
          </button>
        </div>
      </div>
    );
  }

  return (
    <div id="tela-pesagem-manual" className="px-4 flex flex-col h-full">
      <div className="flex items-center justify-between mb-4 shrink-0">
        <div className="flex items-center">
          <button
            onClick={() => mudarTela('home')}
            className="text-gray-600 mr-3 text-lg"
          >
            <i className="fas fa-arrow-left"></i>
          </button>
          <h2 className="text-sm font-bold text-gray-800">PESAGEM MANUAL</h2>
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

      {/* Formulário de Lançamento Manual */}
      <div className="bg-white border border-gray-300 p-4 rounded-md shadow-sm mb-4 shrink-0">
        <p className="text-gray-800 font-bold text-xs mb-1">Lançamento Manual</p>
        <p className="text-[10px] text-gray-500 mb-3">
          Produção: {formatarDataISO(dataProducaoISO)}
        </p>

        {/* Busca de Produto */}
        <div ref={buscaContainerRef} className="mb-3 relative">
          <label className="block text-xs font-bold text-gray-700 mb-1">Código do Produto</label>
          <div className="relative">
            <i className="fas fa-search absolute left-3 top-3 text-gray-400 text-sm"></i>
            <input
              ref={buscaInputRef}
              type="text"
              value={codigoProdutoDigitado}
              onChange={(e) => {
                // Só dígitos — o campo alimenta a etiqueta de largura fixa
                const val = e.target.value.replace(/\D/g, '');
                setCodigoProdutoDigitado(val);
                if (val.length >= 3) buscarProduto(val);
              }}
              onClick={(e) => {
                e.stopPropagation();
                // Só abre a busca se o campo estiver vazio
                if (!codigoProdutoDigitado) {
                  setTermoBuscaProduto('');
                  setProdutosEncontrados([]);
                  setMostrarBuscaProdutos(true);
                }
              }}
              onFocus={(e) => {
                // Abre busca ao focar se vazio
                if (!codigoProdutoDigitado) {
                  setTermoBuscaProduto('');
                  setProdutosEncontrados([]);
                  setMostrarBuscaProdutos(true);
                }
              }}
              placeholder="Digite o código do produto ou toque para buscar..."
              className="w-full border border-gray-300 rounded p-2 pl-8 text-sm focus:outline-none focus:border-[#1F3B56]"
            />
            {codigoProdutoDigitado && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setCodigoProdutoDigitado('');
                  setProdutoNomeEncontrado('');
                  setMostrarBuscaProdutos(false);
                }}
                className="absolute right-3 top-3 text-gray-400"
              >
                <i className="fas fa-times"></i>
              </button>
            )}
          </div>

          {/* Dropdown de busca de produtos - dentro do mesmo container */}
          {mostrarBuscaProdutos && (
            <div className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-hidden">
              <div className="p-2 border-b border-gray-200">
                <input
                  type="text"
                  value={termoBuscaProduto}
                  onChange={(e) => {
                    const val = e.target.value;
                    setTermoBuscaProduto(val);
                    buscarProdutosLista(val);
                  }}
                  placeholder="Buscar por nome ou código..."
                  autoFocus
                  className="w-full border border-gray-300 rounded p-2 text-xs focus:outline-none focus:border-[#1F3B56]"
                />
              </div>
              <div className="max-h-48 overflow-y-auto">
                {buscandoProdutos ? (
                  <div className="p-3 text-center text-gray-500 text-xs">
                    <i className="fas fa-spinner fa-spin mr-1"></i> Buscando...
                  </div>
                ) : termoBuscaProduto && produtosEncontrados.length === 0 ? (
                  <div className="p-3 text-center text-gray-500 text-xs">Nenhum produto encontrado</div>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {produtosEncontrados.map((produto) => (
                      <li key={produto.CODIGO}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            selecionarProduto(produto);
                          }}
                          className="w-full p-2 text-left hover:bg-gray-50 transition text-sm"
                        >
                          <p className="font-medium text-gray-900 truncate">{produto.CODIGO} - {produto.PRODUTO}</p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {produtoNomeEncontrado && (
            <p className="text-xs mt-1 text-gray-600">{produtoNomeEncontrado}</p>
          )}
        </div>

        {/* Lançamento Quantidade e Peso */}
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Quantidade</label>
            <input
              type="number"
              value={quantidade}
              onChange={(e) => setQuantidade(parseInt(e.target.value, 10) || 0)}
              min="1"
              className="w-full border border-gray-300 rounded p-2 text-lg text-center font-bold text-gray-800 focus:outline-none focus:border-[#1F3B56]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Peso (kg)</label>
            <input
              type="number"
              step="0.1"
              value={peso}
              onChange={(e) => setPeso(parseFloat(e.target.value) || 0)}
              min="0.1"
              className="w-full border border-gray-300 rounded p-2 text-lg text-center font-bold text-gray-800 focus:outline-none focus:border-[#1F3B56]"
            />
          </div>
        </div>

        {erroPesagem && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded p-2 mb-3 text-xs">
            {erroPesagem.mensagem}
          </div>
        )}

        {/* Botão Adicionar */}
        <button
          onClick={processarPesagemManual}
          disabled={salvando}
          className={`w-full transition text-white font-bold py-3 rounded-md uppercase text-sm mb-3 ${
            salvando ? 'bg-green-600' : 'bg-[#1F3B56] hover:bg-gray-800'
          }`}
        >
          {salvando ? (
            <>
              <i className="fas fa-check mr-1"></i> Salvo com Sucesso
            </>
          ) : (
            <>
              <i className="fas fa-plus mr-1"></i> Adicionar Registro
            </>
          )}
        </button>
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
        {registros.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-gray-400 text-sm">
            Nenhuma pesagem lançada
          </div>
        ) : (
          registros.map((registro, index) => (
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
          ))
        )}
      </div>

      <button
        onClick={() => mudarTela('home')}
        className="w-full bg-[#1F3B56] hover:bg-gray-800 transition text-white font-bold py-3 rounded-md uppercase text-sm shrink-0"
      >
        Finalizar Pesagem
      </button>
    </div>
  );
};

export default PesagemManualScreen;