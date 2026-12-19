import React, { useState, useEffect, useCallback } from 'react';
import { api, hojeISO } from './api';

import DashboardPrincipal from './pages/DashboardPrincipal';
import ContasPage from './pages/ContasPage';
import RomaneioPage from './pages/RomaneioPage';
import RendimentoPage from './pages/RendimentoPage';
import EstoquePage from './pages/EstoquePage';
import DrePage from './pages/DrePage';
import FinanceiroPage from './pages/FinanceiroPage';
import VendasPage from './pages/VendasPage';
import ProducaoPage from './pages/ProducaoPage';

const NAV = [
  { key: 'principal', label: 'Visão Geral', group: 'DASHBOARDS', icon: '📊' },
  { key: 'financeiro', label: 'Painel Financeiro', group: 'FINANCEIRO', icon: '💵' },
  { key: 'contas', label: 'Contas a Pagar / Receber', group: 'FINANCEIRO', icon: '💳' },
  { key: 'dre', label: 'DRE', group: 'FINANCEIRO', icon: '📋' },
  { key: 'vendas', label: 'Painel de Vendas', group: 'VENDAS', icon: '🛒' },
  { key: 'producao', label: 'Produção e Rendimento', group: 'ABATE', icon: '🏭' },
  { key: 'romaneio', label: 'Romaneio (Tempo Real)', group: 'ABATE', icon: '🐂' },
  { key: 'rendimento', label: 'Rendimento de Abate', group: 'ABATE', icon: '🥩' },
  { key: 'estoque', label: 'Estoque', group: 'OPERACIONAL', icon: '📦' },
];

const PRESETS = [
  { label: 'Hoje', days: 0 },
  { label: 'Ontem', days: 1 },
  { label: '7 dias', days: 7 },
  { label: '30 dias', days: 30 },
];

function isoLocal(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isoDaysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoLocal(d);
}

function Page({ page, dataIni, dataFim, grupo, onSelectGrupo, onBackEstoque, onNavigate }) {
  switch (page) {
    case 'financeiro': return <FinanceiroPage dataIni={dataIni} dataFim={dataFim} />;
    case 'contas': return <ContasPage />;
    case 'vendas': return <VendasPage dataIni={dataIni} dataFim={dataFim} />;
    case 'producao': return <ProducaoPage data={dataFim} />;
    case 'romaneio': return <RomaneioPage />;
    case 'rendimento': return <RendimentoPage />;
    case 'estoque': return <EstoquePage grupo={grupo} onBack={onBackEstoque} />;
    case 'dre': return <DrePage dataIni={dataIni} dataFim={dataFim} />;
    default: return (
      <DashboardPrincipal
        dataIni={dataIni}
        dataFim={dataFim}
        onSelectGrupo={onSelectGrupo}
        onNavigate={onNavigate}
      />
    );
  }
}

export default function App() {
  const [page, setPage] = useState('principal');
  const [grupo, setGrupo] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [conn, setConn] = useState({ online: false, mock: true, message: 'verificando…' });
  const [dataIni, setDataIni] = useState(hojeISO());
  const [dataFim, setDataFim] = useState(hojeISO());

  const checkHealth = useCallback(async () => {
    try {
      setConn(await api.health());
    } catch (e) {
      setConn({ online: false, mock: true, message: 'API indisponível', lastError: String(e) });
    }
  }, []);

  useEffect(() => {
    checkHealth();
    const t = setInterval(checkHealth, 15000);
    return () => clearInterval(t);
  }, [checkHealth]);

  const navigate = (key) => {
    setPage(key);
    if (key !== 'estoque') setGrupo(null);
    setMenuOpen(false);
    window.scrollTo(0, 0);
  };

  const selectGrupo = (g) => {
    setGrupo(g);
    setPage('estoque');
    setMenuOpen(false);
    window.scrollTo(0, 0);
  };

  const groups = [...new Set(NAV.map((n) => n.group))];

  return (
    <div className="app-shell">
      <aside className={'sidebar' + (menuOpen ? ' open' : '')}>
        <div className="brand">
          BSSI · Painéis
          <small>Acompanhamento frigorífico</small>
        </div>
        <nav>
          {groups.map((g) => (
            <React.Fragment key={g}>
              <div className="nav-group">{g}</div>
              {NAV.filter((n) => n.group === g).map((n) => (
                <a
                  key={n.key}
                  className={'nav-link' + (page === n.key ? ' active' : '')}
                  onClick={() => navigate(n.key)}
                  href="#"
                >
                  <span>{n.icon}</span> {n.label}
                </a>
              ))}
            </React.Fragment>
          ))}
        </nav>
        <div className="conn-status">
          <span className={`dot ${conn.online ? 'on' : 'off'}`} />
          {conn.online ? 'Firebird conectado' : 'Dados de demonstração'}
          {conn.lastError ? <small>{conn.lastError}</small> : null}
        </div>
      </aside>

      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}

      <main className="main">
        <div className="topbar">
          <button
            className="menu-toggle"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Abrir menu"
            aria-expanded={menuOpen}
          >
            ☰
          </button>
          <span className="topbar-title">BSSI · Painéis</span>
        </div>

        <div className="filter-bar">
          <label>De</label>
          <input type="date" value={dataIni} onChange={(e) => setDataIni(e.target.value)} />
          <label>Até</label>
          <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
          <div className="presets">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                className="btn small outline"
                onClick={() => { setDataIni(isoDaysAgo(p.days)); setDataFim(hojeISO()); }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <span className="source-tag" style={{ marginLeft: 'auto' }}>
            {conn.online ? 'Fonte: Firebird' : 'Fonte: Demonstração'}
          </span>
        </div>
        <Page
          page={page}
          dataIni={dataIni}
          dataFim={dataFim}
          grupo={grupo}
          onSelectGrupo={selectGrupo}
          onBackEstoque={() => navigate('principal')}
          onNavigate={navigate}
        />
      </main>
    </div>
  );
}
