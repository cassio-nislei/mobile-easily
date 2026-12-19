import React, { useEffect, useState } from 'react';
import { Screen } from '../types';
import iconeAuto from '../../assets/icones/auto.svg?raw';
import iconePesa from '../../assets/icones/pesa.svg?raw';
import iconeSinc from '../../assets/icones/sinc.svg?raw';
import iconeList from '../../assets/icones/list.svg?raw';
import iconeGeral from '../../assets/icones/geral.svg?raw';
import iconeBal from '../../assets/icones/bal.svg?raw';
import iconeServ from '../../assets/icones/serv.svg?raw';
import { type FiltroPesagem, buscarFiltroPesagem, listarPedidosView } from '../db/repositorios/pedidosView';

interface HomeScreenProps {
  mudarTela: (tela: Screen) => void;
  /** Abre a tela de pesagem já filtrada pelo pedido selecionado */
  iniciarPesagem: (codigo: string) => void;
  autoBalanca: boolean;
  autoScanner: boolean;
  versaoBanco: number;
}

interface ItemMenu {
  icone: string;
  titulo: string;
  acao?: () => void;
}

// Injeta o SVG cru (sem fill) herdando a cor do texto atual
const IconeSvg: React.FC<{ svg: string; className?: string }> = ({ svg, className }) => (
  <span
    className={`fill-current [&_svg]:w-full [&_svg]:h-full ${className ?? ''}`}
    dangerouslySetInnerHTML={{ __html: svg }}
  />
);

const HomeScreen: React.FC<HomeScreenProps> = ({
  mudarTela,
  iniciarPesagem,
  autoBalanca,
  autoScanner,
  versaoBanco,
}) => {
  const [pedidos, setPedidos] = useState(() => listarPedidosView(100));
  const [busca, setBusca] = useState('');

  useEffect(() => {
    setPedidos(listarPedidosView(100));
  }, [versaoBanco]);

  const termoBusca = busca.trim().toLocaleLowerCase();
  const pedidosFiltrados = termoBusca
    ? pedidos.filter((item) =>
        // Campos vêm do espelho do ERP e podem ser NULL (ex: obs1, apelido)
        [item.PEDIDO, item.CLIENTE, item.OBS1].some((campo) =>
          (campo ?? '').toLocaleLowerCase().includes(termoBusca),
        ),
      )
    : pedidos;

  // Clica no pedido: aplica o filtro e respeita o modo manual/automático configurado.
  const selecionarPedido = (codigo: string) => {
    const filtro = buscarFiltroPesagem(codigo);
    if (!filtro) return;

    iniciarPesagem(filtro.CODIGO);
    if (!autoBalanca && !autoScanner) mudarTela('pesagem-manual');
  };

  // Logica de direcionamento: so vai para modo manual se balanca E scanner estiverem desautomatizados
  const verificarModoPesagem = () => {
    if (!autoBalanca && !autoScanner) {
      mudarTela('pesagem-manual');
    } else {
      mudarTela('pesagem');
    }
  };

  // Grade de atalhos: 3 por linha; o Ultimo (Config. Servidor) fica sozinho, centralizado, abaixo
  const itensMenu: ItemMenu[] = [
    { icone: iconeAuto, titulo: 'Lancamento' },
    { icone: iconePesa, titulo: 'Iniciar Pesagem', acao: verificarModoPesagem },
    { icone: iconeSinc, titulo: 'Sincronizar', acao: () => mudarTela('sincronizacao') },
    { icone: iconeList, titulo: 'Relatorios', acao: () => mudarTela('relatorios') },
    { icone: iconeGeral, titulo: 'Config. Geral', acao: () => mudarTela('configuracao') },
    { icone: iconeBal, titulo: 'Config. Balanca', acao: () => mudarTela('config-balanca') },
    { icone: iconeServ, titulo: 'Config. Servidor', acao: () => mudarTela('config-servidor') },
  ];

  return (
    <div id="tela-home" className="flex flex-col min-h-full px-4">
      <div className="mb-4">
        <p className="text-gray-500 text-sm">Dispositivo conectado a balanca</p>
        <p className="text-gray-800 font-bold text-sm">App Easily Pesagem</p>
        <p className="text-gray-500 text-xs mt-1"><i className="fas fa-battery-full"></i> 100%</p>
      </div>

      <input
        type="text"
        placeholder=" Buscar pedido para pesagem..."
        value={busca}
        onChange={(evento) => setBusca(evento.target.value)}
        className="w-full text-xs p-3 rounded-md border border-gray-300 shadow-sm mb-4 focus:outline-none focus:border-[#1F3B56]"
      />

      {/* Lista de pedidos */}
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2 mb-4">
        {pedidosFiltrados.map((item) => (
          <button
            key={item.PEDIDO}
            type="button"
            onClick={() => selecionarPedido(item.PEDIDO)}
            className="bg-white border border-blue-200 rounded-md p-3 flex justify-between items-center shadow-sm text-left w-full"
          >
            <div className="min-w-0">
              <div className="flex justify-between items-center">
                <p className="font-bold text-sm text-gray-900">
                  {item.PEDIDO}
                </p>
                <span className="text-[10px] font-bold text-gray-700">{item.ANDAMENTO}</span>
              </div>
              <p className="text-[10px] text-gray-500">
                {item.CLIENTE}
              </p>
              <p className="text-[10px] text-gray-500">
                {item.OBS1}
              </p>
              <p className="text-[10px] text-gray-500">
                {item.PRODUTOS} produtos
              </p>
              <p className="text-[10px] text-gray-500">
                {item.DATA}
              </p>
            </div>
          </button>
        ))}
        {pedidosFiltrados.length === 0 && (
          <p className="text-gray-400 text-sm text-center py-8">Nenhum pedido encontrado</p>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 mt-auto pt-4 pb-4">
        {itensMenu.map((item, indice) => (
          <button
            key={item.titulo}
            onClick={item.acao}
            className={`bg-[#1F3B56] hover:bg-gray-800 active:scale-95 transition text-white rounded-md min-h-[76px] px-1 py-3 flex flex-col items-center justify-center gap-1.5 shadow-sm ${
              indice === itensMenu.length - 1 ? 'col-start-2' : ''
            }`}
          >
            <IconeSvg svg={item.icone} className="w-8 h-8" />
            <span className="text-[10px] font-bold uppercase leading-tight text-center">{item.titulo}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export default HomeScreen;
