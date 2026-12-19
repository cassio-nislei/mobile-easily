import React, { useState } from 'react';
import { Screen } from '../types';
import {
  CHAVES,
  obterValor,
  PADROES_GERAL,
  salvarConfigGeral,
  type TabelaLancamento,
} from '../db/repositorios/configuracoes';

interface ConfigGeralScreenProps {
  mudarTela: (tela: Screen) => void;
  autoBalanca: boolean;
  autoScanner: boolean;
  onAutoBalancaChange: (valor: boolean) => void;
  onAutoScannerChange: (valor: boolean) => void;
  /** Tabela de lançamento de produção escolhida (desossa ou miudos). */
  tabelaLancamento: TabelaLancamento;
  onTabelaLancamentoChange: (valor: TabelaLancamento) => void;
}

const ConfigGeralScreen: React.FC<ConfigGeralScreenProps> = ({
  mudarTela,
  autoBalanca,
  autoScanner,
  onAutoBalancaChange,
  onAutoScannerChange,
  tabelaLancamento,
  onTabelaLancamentoChange,
}) => {
  // Parâmetros do código de barras — carregados do banco local
  const [tamanhoCodigo, setTamanhoCodigo] = useState(() =>
    obterValor(CHAVES.tamanhoCodigo, PADROES_GERAL.tamanhoCodigo),
  );
  const [posicaoProduto, setPosicaoProduto] = useState(() =>
    obterValor(CHAVES.posicaoProduto, PADROES_GERAL.posicaoProduto),
  );
  const [posicaoQtde, setPosicaoQtde] = useState(() =>
    obterValor(CHAVES.posicaoQtde, PADROES_GERAL.posicaoQtde),
  );

  const salvar = () => {
    salvarConfigGeral({
      autoBalanca,
      autoScanner,
      tamanhoCodigo,
      posicaoProduto,
      posicaoQtde,
      tabelaLancamento,
    });
    mudarTela('home');
  };

  return (
    <div id="tela-configuracao" className="px-4">
      <div className="flex items-center mb-4">
        <button
          onClick={() => mudarTela('home')}
          className="text-gray-600 mr-4 text-xl"
        >
          <i className="fas fa-arrow-left"></i>
        </button>
        <h2 className="text-lg font-bold text-gray-800">CONFIG. GERAIS</h2>
      </div>

      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-700 mb-3 border-b pb-2">Modo de Operação</h3>
        <div className="flex justify-between items-center mb-3">
          <span className="text-sm text-gray-700">Automático para Balança</span>
          <div className="relative inline-block w-12 mr-2 align-middle select-none transition duration-200 ease-in">
            <input
              type="checkbox"
              name="toggle"
              id="toggle-balanca"
              checked={autoBalanca}
              onChange={() => onAutoBalancaChange(!autoBalanca)}
              className="toggle-checkbox absolute block w-6 h-6 rounded-full bg-white border-4 appearance-none cursor-pointer"
            />
            <label
              htmlFor="toggle-balanca"
              className="toggle-label block overflow-hidden h-6 rounded-full bg-gray-300 cursor-pointer"
            ></label>
          </div>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-700">Automático para Scanner</span>
          <div className="relative inline-block w-12 mr-2 align-middle select-none transition duration-200 ease-in">
            <input
              type="checkbox"
              name="toggle"
              id="toggle-scanner"
              checked={autoScanner}
              onChange={() => onAutoScannerChange(!autoScanner)}
              className="toggle-checkbox absolute block w-6 h-6 rounded-full bg-white border-4 appearance-none cursor-pointer"
            />
            <label
              htmlFor="toggle-scanner"
              className="toggle-label block overflow-hidden h-6 rounded-full bg-gray-300 cursor-pointer"
            ></label>
          </div>
        </div>
      </div>

      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-700 mb-2 border-b pb-2">Lançamento de Produção</h3>
        <p className="text-xs text-gray-500 mb-2">
          Tabela usada na tela de Desossa/Miúdos. A escolha fica salva e é restaurada
          na próxima abertura do app.
        </p>
        <div className="flex bg-gray-200 rounded-md p-1">
          <button
            type="button"
            onClick={() => onTabelaLancamentoChange('desossa')}
            disabled={tabelaLancamento === 'desossa'}
            aria-label="Usar tabela DESOSSA nos lançamentos"
            className={`flex-1 py-2 rounded-md text-xs font-bold uppercase ${
              tabelaLancamento === 'desossa' ? 'bg-green-600 text-white shadow-sm' : 'text-gray-600'
            }`}
          >
            Desossa
          </button>
          <button
            type="button"
            onClick={() => onTabelaLancamentoChange('miudos')}
            disabled={tabelaLancamento === 'miudos'}
            aria-label="Usar tabela MIÚDOS nos lançamentos"
            className={`flex-1 py-2 rounded-md text-xs font-bold uppercase ${
              tabelaLancamento === 'miudos' ? 'bg-orange-500 text-white shadow-sm' : 'text-gray-600'
            }`}
          >
            Miúdos
          </button>
        </div>
        <p className="text-[10px] text-gray-500 mt-2">
          Tabela ativa:{' '}
          <span className="font-bold text-gray-700">
            {tabelaLancamento === 'desossa' ? 'DESOSSA' : 'MIÚDOS'}
          </span>
        </p>
      </div>

      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-700 mb-2 border-b pb-2">Parâmetros do Código de Barras</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
          <div className="col-span-1 sm:col-span-2">
            <label className="block text-xs font-bold text-gray-700 mb-1">Tamanho total do código</label>
            <input
              type="number"
              value={tamanhoCodigo}
              onChange={(e) => setTamanhoCodigo(e.target.value)}
              className="w-full border border-gray-300 rounded p-2 text-sm focus:outline-none focus:border-[#1F3B56]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Posição Produto</label>
            <input
              type="text"
              placeholder="Ex: 1-6"
              value={posicaoProduto}
              onChange={(e) => setPosicaoProduto(e.target.value)}
              className="w-full border border-gray-300 rounded p-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Posição Qtde.</label>
            <input
              type="text"
              placeholder="Ex: 7-9"
              value={posicaoQtde}
              onChange={(e) => setPosicaoQtde(e.target.value)}
              className="w-full border border-gray-300 rounded p-2 text-sm"
            />
          </div>
        </div>
      </div>

      <button
        onClick={salvar}
        className="w-full bg-[#1F3B56] hover:bg-gray-800 transition text-white font-bold py-3 rounded-md uppercase text-sm mt-2"
      >
        Salvar
      </button>
    </div>
  );
};

export default ConfigGeralScreen;
