import React, { useEffect, useState } from 'react';
import { Screen } from '../types';
import { listarPedidos } from '../db/repositorios/pedidos';
import { listarEmbarques } from '../db/repositorios/embarques';
import { formatarDataISO } from '../utils/datasProducao';

interface RelatoriosScreenProps {
  mudarTela: (tela: Screen, codigoPedido?: string) => void;
}

interface RelatorioItem {
  codigo: string;
  data: string;
  lote: string;
  qtdAnimais: number;
  totalKg: number;
}

const formatarPeso = (valor: number) => `${valor.toFixed(2).replace('.', ',')} kg`;

const RelatoriosScreen: React.FC<RelatoriosScreenProps> = ({ mudarTela }) => {
  const [relatorios, setRelatorios] = useState<RelatorioItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [filtroLote, setFiltroLote] = useState('');
  const [filtroData, setFiltroData] = useState('');

  // Agrega o espelho local em uma leitura, evitando N+1 chamadas remotas.
  const carregarDados = () => {
    setCarregando(true);
    setErro(null);
    try {
      const pedidos = listarPedidos(1000);
      const embarques = listarEmbarques(10000);
      const totaisPorPedido = new Map<string, { qtdAnimais: number; totalKg: number }>();

      for (const embarque of embarques) {
        const codigoPedido = embarque.CODPEDIDO ?? embarque.ROMANEIO ?? '';
        if (!codigoPedido) continue;
        const atual = totaisPorPedido.get(codigoPedido) ?? { qtdAnimais: 0, totalKg: 0 };
        atual.qtdAnimais += embarque.QTDEPC ?? 0;
        atual.totalKg += embarque.QTDEKG ?? 0;
        totaisPorPedido.set(codigoPedido, atual);
      }

      setRelatorios(
        pedidos.map((pedido) => {
          const total = totaisPorPedido.get(pedido.CODIGO) ?? { qtdAnimais: 0, totalKg: 0 };
          return {
            codigo: pedido.CODIGO,
            data: pedido.DATA ? formatarDataISO(pedido.DATA) : '',
            lote: pedido.OBS1 ?? '',
            qtdAnimais: total.qtdAnimais,
            totalKg: total.totalKg,
          };
        }),
      );
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : 'Erro ao carregar relatórios locais';
      console.error('Erro ao carregar relatórios:', error);
      setRelatorios([]);
      setErro(mensagem);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    carregarDados();
  }, []);

  const relatoriosFiltrados = relatorios.filter((r) => {
    const matchLote = !filtroLote || r.lote.toLowerCase().includes(filtroLote.toLowerCase());
    const matchData = !filtroData || r.data.includes(filtroData);
    return matchLote && matchData;
  });

  return (
    <div id="tela-relatorios" className="px-4 flex flex-col h-full">
      <div className="flex items-center mb-4 shrink-0">
        <button
          onClick={() => mudarTela('home')}
          className="text-gray-600 mr-4 text-xl"
        >
          <i className="fas fa-arrow-left"></i>
        </button>
        <h2 className="text-lg font-bold text-gray-800">RELATÓRIOS</h2>
      </div>

      <p className="text-sm font-bold text-gray-800 mb-1 shrink-0">Pesagens efetuadas</p>
      <p className="text-[10px] text-gray-500 mb-3 shrink-0">
        Escolha qual relatório deseja abrir em detalhes
      </p>

      {carregando && (
        <div className="flex-1 flex items-center justify-center">
          <i className="fas fa-spinner fa-spin text-3xl text-[#1F3B56]"></i>
        </div>
      )}

      {!carregando && erro && (
        <div className="flex-1 flex flex-col items-center justify-center px-4 text-center">
          <i className="fas fa-exclamation-triangle text-3xl text-red-600"></i>
          <p className="text-sm font-bold text-gray-700 mt-3">
            Não foi possível carregar os relatórios locais
          </p>
          <p className="text-xs text-gray-500 mt-1 mb-4">{erro}</p>
          <button
            type="button"
            onClick={carregarDados}
            className="bg-[#1F3B56] hover:bg-gray-800 text-white text-xs font-bold uppercase px-5 py-3 rounded-md"
          >
            Tentar novamente
          </button>
        </div>
      )}

      {!carregando && !erro && (
        <>
          <div className="flex flex-col sm:flex-row gap-2 mb-4 shrink-0">
            <input
              type="text"
              placeholder="Filtrar lote"
              value={filtroLote}
              onChange={(e) => setFiltroLote(e.target.value)}
              className="flex-1 border border-gray-300 p-2 rounded text-xs"
            />
            <input
              type="text"
              placeholder="Data"
              value={filtroData}
              onChange={(e) => setFiltroData(e.target.value)}
              className="flex-1 border border-gray-300 p-2 rounded text-xs"
            />
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
            {relatoriosFiltrados.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-gray-400">
                <i className="fas fa-inbox text-3xl mb-2"></i>
                <p className="text-sm">Nenhum relatório encontrado</p>
              </div>
            ) : (
              <div className="space-y-2">
                {relatoriosFiltrados.map((rel) => (
                  <div
                    key={rel.codigo}
                    className="bg-white border border-gray-300 rounded-md p-3 shadow-sm"
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-xs text-gray-800 font-bold">{rel.data}</span>
                      <input
                        type="radio"
                        name="rel"
                        checked={selecionado === rel.codigo}
                        onChange={() => setSelecionado(rel.codigo)}
                        className="text-[#1F3B56]"
                      />
                    </div>
                    <p className="text-xs text-gray-600">{rel.qtdAnimais} animal(is) pesado(s)</p>
                    <p className="text-xs text-gray-600 mb-2">Lote: {rel.lote || '—'}</p>
                    <div className="flex justify-between items-center mt-2 border-t pt-2">
                      <button
                        onClick={() => {
                          setSelecionado(rel.codigo);
                          mudarTela('relatorio-detalhado', rel.codigo);
                        }}
                        className="bg-[#6A8296] text-white text-[10px] px-2 py-1 rounded-full"
                      >
                        Detalhado
                      </button>
                      <span className="text-xs font-bold">(Total {formatarPeso(rel.totalKg)})</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default RelatoriosScreen;
