import React, { ReactNode } from 'react';

interface LayoutProps {
  children: ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <div className="bg-gray-200 min-h-screen">
      {/* Container responsivo: mobile first, escala para tablet e desktop */}
      <div className="min-h-screen w-full max-w-[430px] mx-auto bg-white shadow-2xl overflow-hidden border-x border-gray-300">
        {/* Header Barra de Status - apenas em telas menores que md (mobile) */}
        <div className="hidden md:flex absolute top-0 w-full h-6 bg-transparent justify-between items-center px-6 pt-2 z-50">
          <span className="text-xs font-bold text-gray-800">10:00</span>
          <div className="flex space-x-1">
            <i className="fas fa-signal text-xs text-gray-800"></i>
            <i className="fas fa-wifi text-xs text-gray-800"></i>
            <i className="fas fa-battery-full text-xs text-gray-800"></i>
          </div>
        </div>

        {/* CONTEÚDO SCROLLÁVEL - altura total responsiva */}
        <div className="w-full min-h-screen overflow-y-auto no-scrollbar bg-[#F0F2F5] relative">
          <div className="md:pt-10 md:pb-8">
            {children}
          </div>
        </div>

        {/* Indicador Home do iOS - apenas em mobile */}
        <div className="md:hidden absolute bottom-2 w-full flex justify-center z-50">
          <div className="w-1/3 h-1 bg-gray-300 rounded-full"></div>
        </div>
      </div>
    </div>
  );
};

export default Layout;