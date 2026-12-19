import React, { useState } from 'react';
import { Screen } from '../types';
import {
  ConfigBalancaDados,
  carregarConfigBalanca,
  salvarConfigBalanca,
} from '../db/repositorios/configuracoes';

interface ConfigBalancaScreenProps {
  mudarTela: (tela: Screen) => void;
}

const ConfigBalancaScreen: React.FC<ConfigBalancaScreenProps> = ({ mudarTela }) => {
  // Todos os campos carregados do banco local (ou padrões do protótipo)
  const [dados, setDados] = useState<ConfigBalancaDados>(() => carregarConfigBalanca());

  const atualizar = <K extends keyof ConfigBalancaDados>(
    campo: K,
    valor: ConfigBalancaDados[K],
  ) => {
    setDados((anterior) => ({ ...anterior, [campo]: valor }));
  };

  const salvar = () => {
    salvarConfigBalanca(dados);
    mudarTela('home');
  };

  return (
    <div id="tela-config-balanca" className="px-4 pb-6">
      <div className="flex items-center mb-4">
        <button
          onClick={() => mudarTela('home')}
          className="text-gray-600 mr-4 text-xl"
        >
          <i className="fas fa-arrow-left"></i>
        </button>
        <h2 className="text-lg font-bold text-gray-800 uppercase">Configuração Balança</h2>
      </div>

      {/* Comunicação Bluetooth (C06) */}
      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-800 mb-3 border-b pb-2">
          <i className="fab fa-bluetooth text-blue-600 mr-2"></i>Comunicação Bluetooth
        </h3>

        <div className="flex justify-between items-center mb-3">
          <span className="text-sm text-gray-700">App MGR Mobile</span>
          <div className="relative inline-block w-10 align-middle select-none transition duration-200 ease-in">
            <input
              type="checkbox"
              className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer"
              checked={dados.btAppMgr}
              onChange={() => atualizar('btAppMgr', !dados.btAppMgr)}
            />
            <label className="toggle-label block overflow-hidden h-5 rounded-full bg-gray-300 cursor-pointer"></label>
          </div>
        </div>

        <div className="mb-3">
          <div className="flex justify-between items-center mb-1">
            <span className="text-sm text-gray-700">Leitor de Brinco 1 (Ltr1)</span>
            <div className="relative inline-block w-10 align-middle select-none transition duration-200 ease-in">
              <input
                type="checkbox"
                className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer"
                checked={dados.btLeitorBrinco}
                onChange={() => atualizar('btLeitorBrinco', !dados.btLeitorBrinco)}
              />
              <label className="toggle-label block overflow-hidden h-5 rounded-full bg-gray-300 cursor-pointer"></label>
            </div>
          </div>
          <select
            value={dados.btProtocoloBrinco}
            onChange={(e) => atualizar('btProtocoloBrinco', e.target.value)}
            className="w-full border border-gray-300 rounded p-2 text-xs bg-gray-50 focus:outline-none"
          >
            <option>Prot 1 - AllFlex RS420</option>
            <option>Prot 2 - AllFlex RS340</option>
            <option>Prot 3 - Tru-Test XRS2</option>
            <option>Prot 5 - Gallagher</option>
          </select>
        </div>

        <div className="mt-3 pt-3 border-t border-gray-100">
          <p className="text-[10px] text-gray-500 uppercase tracking-wider">Endereço MAC da Balança</p>
          <p className="text-xs font-mono font-bold text-gray-800">{dados.macBalanca}</p>
        </div>
      </div>

      {/* Comunicação Wi-Fi / Rede (Estudo Frontend) */}
      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-800 mb-3 border-b pb-2">
          <i className="fas fa-wifi text-green-600 mr-2"></i>Comunicação Wi-Fi
        </h3>
        <div className="flex justify-between items-center mb-3">
          <span className="text-sm text-gray-700">Módulo Wi-Fi</span>
          <div className="relative inline-block w-10 align-middle select-none transition duration-200 ease-in">
            <input
              type="checkbox"
              className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer"
              checked={dados.wifiModulo}
              onChange={() => atualizar('wifiModulo', !dados.wifiModulo)}
            />
            <label className="toggle-label block overflow-hidden h-5 rounded-full bg-gray-300 cursor-pointer"></label>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2">
          <input
            type="text"
            placeholder="SSID da Rede"
            value={dados.wifiSsid}
            onChange={(e) => atualizar('wifiSsid', e.target.value)}
            className="w-full border border-gray-300 rounded p-2 text-xs focus:outline-none focus:border-[#1F3B56]"
          />
          <input
            type="password"
            placeholder="Senha"
            value={dados.wifiSenha}
            onChange={(e) => atualizar('wifiSenha', e.target.value)}
            className="w-full border border-gray-300 rounded p-2 text-xs focus:outline-none focus:border-[#1F3B56]"
          />
        </div>
      </div>

      {/* Parâmetros de Pesagem (C01, C02, C80) */}
      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-800 mb-3 border-b pb-2">
          <i className="fas fa-weight text-gray-600 mr-2"></i>Parâmetros de Pesagem
        </h3>

        <div className="mb-3">
          <label className="block text-xs font-bold text-gray-700 mb-1">Divisão / Casas Decimais</label>
          <select
            value={dados.divisao}
            onChange={(e) => atualizar('divisao', e.target.value)}
            className="w-full border border-gray-300 rounded p-2 text-xs bg-white focus:outline-none"
          >
            <option>0,1 kg (0 a 500kg)</option>
            <option>0,5 kg (0 a 499,5kg)</option>
            <option>1,0 kg (500 a 1999kg)</option>
            <option>2,0 kg (2000 a 3000kg)</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Filtro Digital (C01)</label>
            <select
              value={dados.filtroDigital}
              onChange={(e) => atualizar('filtroDigital', e.target.value)}
              className="w-full border border-gray-300 rounded p-2 text-xs bg-white"
            >
              <option>1 (Mínimo)</option>
              <option>3</option>
              <option>6 (Máximo)</option>
              <option>A1</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Filtro Estatístico (C02)</label>
            <select
              value={dados.filtroEstatistico}
              onChange={(e) => atualizar('filtroEstatistico', e.target.value)}
              className="w-full border border-gray-300 rounded p-2 text-xs bg-white"
            >
              <option>Desligado</option>
              <option>10 Amostras</option>
              <option>20 Amostras</option>
            </select>
          </div>
        </div>

        <div className="mb-3 pt-2 border-t border-gray-100">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-bold text-gray-700">Pesagem Automática (C80)</span>
            <div className="relative inline-block w-10 align-middle select-none transition duration-200 ease-in">
              <input
                type="checkbox"
                className="toggle-checkbox absolute block w-5 h-5 rounded-full bg-white border-4 appearance-none cursor-pointer"
                checked={dados.pesagemAutomatica}
                onChange={() => atualizar('pesagemAutomatica', !dados.pesagemAutomatica)}
              />
              <label className="toggle-label block overflow-hidden h-5 rounded-full bg-gray-300 cursor-pointer"></label>
            </div>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-[10px] text-gray-500 mb-1">Peso Mín. (C80B)</label>
              <input
                type="number"
                value={dados.pesoMinimo}
                onChange={(e) => atualizar('pesoMinimo', e.target.value)}
                className="w-full border border-gray-300 rounded p-2 text-xs"
              />
            </div>
            <div className="flex-1">
              <label className="block text-[10px] text-gray-500 mb-1">Tempo de Avaliação</label>
              <input
                type="text"
                value={dados.tempoAvaliacao}
                onChange={(e) => atualizar('tempoAvaliacao', e.target.value)}
                className="w-full border border-gray-300 rounded p-2 text-xs"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Display e Sistema (C08, C09, C10) */}
      <div className="bg-white p-4 rounded-md border border-gray-300 shadow-sm mb-4">
        <h3 className="font-bold text-sm text-gray-800 mb-3 border-b pb-2">
          <i className="fas fa-desktop text-gray-600 mr-2"></i>Sistema e Display
        </h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Tempo Congela (C09)</label>
            <select
              value={dados.tempoCongela}
              onChange={(e) => atualizar('tempoCongela', e.target.value)}
              className="w-full border border-gray-300 rounded p-2 text-xs bg-white"
            >
              <option>Desligado</option>
              <option>3 Segundos</option>
              <option>5 Segundos</option>
              <option>60 Segundos</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Auto Desliga (C08)</label>
            <select
              value={dados.autoDesliga}
              onChange={(e) => atualizar('autoDesliga', e.target.value)}
              className="w-full border border-gray-300 rounded p-2 text-xs bg-white"
            >
              <option>Desativado</option>
              <option>5 Minutos</option>
              <option>15 Minutos</option>
            </select>
          </div>
        </div>
      </div>

      <button
        onClick={salvar}
        className="w-full bg-[#1F3B56] hover:bg-gray-800 transition text-white font-bold py-3 rounded-md uppercase text-sm mt-2 shadow-md"
      >
        Salvar Parâmetros Balança
      </button>
    </div>
  );
};

export default ConfigBalancaScreen;
