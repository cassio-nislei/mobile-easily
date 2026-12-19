import React, { useState, useEffect } from 'react';
import { api, fmtBRL } from '../api';
import { LineCompare, RadarChart, BarChart, Alerts, ListGroup } from '../components/charts';

export default function Dashboard4({ dataIni, dataFim }) {
  const [dados, setDados] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.vendasMesAtual(dataIni, dataFim),
      api.vendasMesAnterior(dataIni, dataFim),
      api.contasPagar(),
      api.contasReceber(),
      api.contasPagarSerie(),
      api.contasReceberSerie(),
      api.resumo(dataIni, dataFim),
      api.estoqueGrupos(),
    ])
      .then(([ma, mp, cp, cr, cps, crs, res, eg]) => alive && setDados({ ma, mp, cp, cr, cps, crs, res, eg }))
      .catch(() => {});
    return () => { alive = false; };
  }, [dataIni, dataFim]);

  if (!dados) return <div className="loading"><div className="spinner" /></div>;

  const res = dados.res;

  // Radar comparativo — normaliza indicadores para 0..100
  const base = [
    res.vendas,
    (res.entrada_banco || 0) + (res.caixa || 0),
    res.total_saida,
    dados.cp.pagas_hoje,
    dados.cr.recebidas_hoje,
  ];
  const max = Math.max(1, ...base);
  const radar = {
    labels: ['Vendas', 'Entradas', 'Saídas', 'Pagas hoje', 'Recebidas hoje'],
    datasets: [{
      label: 'Indicadores do período',
      data: base.map((v) => Math.round((v / max) * 100)),
      borderColor: 'rgba(30,144,255,1)',
      backgroundColor: 'rgba(30,144,255,0.15)',
      pointBackgroundColor: 'rgba(30,144,255,1)',
    }],
  };

  // Alertas derivados dos dados reais
  const alerts = [];
  if (String(res.caixa_status || '').includes('ABERTO')) {
    alerts.push({ level: 'info', text: 'Caixa aberto — movimentações de hoje registradas.' });
  } else {
    alerts.push({ level: 'secondary', text: 'Caixa fechado — sem movimento lançado hoje.' });
  }
  if (dados.cp.qtde_atrasadas > 0) {
    alerts.push({ level: 'danger', text: `${dados.cp.qtde_atrasadas} contas a pagar atrasadas no total de ${fmtBRL(dados.cp.atrasadas)}.` });
  }
  if (dados.cr.qtde_atrasadas > 0) {
    alerts.push({ level: 'danger', text: `${dados.cr.qtde_atrasadas} contas a receber atrasadas no total de ${fmtBRL(dados.cr.atrasadas)}.` });
  }
  if (dados.cp.vencem_hoje > 0) {
    alerts.push({ level: 'warning', text: `${fmtBRL(dados.cp.vencem_hoje)} em contas a pagar vencem hoje.` });
  }
  if (dados.cr.vencem_hoje > 0) {
    alerts.push({ level: 'warning', text: `${fmtBRL(dados.cr.vencem_hoje)} em contas a receber vencem hoje.` });
  }
  if (dados.cp.qtde_pagas_hoje > 0) {
    alerts.push({ level: 'success', text: `${dados.cp.qtde_pagas_hoje} contas pagas hoje (${fmtBRL(dados.cp.pagas_hoje)}).` });
  }
  if (dados.cr.qtde_recebidas_hoje > 0) {
    alerts.push({ level: 'success', text: `${dados.cr.qtde_recebidas_hoje} contas recebidas hoje (${fmtBRL(dados.cr.recebidas_hoje)}).` });
  }
  if (alerts.length === 0) {
    alerts.push({ level: 'light', text: 'Nenhum alerta pendente no momento.' });
  }

  const seriePagar = dados.cps.dados || [];
  const serieReceber = dados.crs.dados || [];

  return (
    <div>
      <div className="page-title">
        <h1>Alertas</h1>
        <p>Tendência de vendas, evolução de contas e alertas automáticos</p>
      </div>

      <div className="grid">
        <div className="panel col-8">
          <h3>Venda Mês Atual × Mês Anterior</h3>
          <LineCompare atual={dados.ma.dados || []} anterior={dados.mp.dados || []} height={280} />
        </div>

        <div className="panel col-4">
          <h3>Alertas</h3>
          <Alerts items={alerts} />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-6">
          <h3>Contas a Pagar — últimos 30 dias</h3>
          <BarChart
            labels={seriePagar.map((d) => d.dia)}
            values={seriePagar.map((d) => d.valor)}
            rgb="242,112,91"
            height={280}
            label="Pagos"
          />
        </div>

        <div className="panel col-6">
          <h3>Contas a Receber — últimos 30 dias</h3>
          <BarChart
            labels={serieReceber.map((d) => d.dia)}
            values={serieReceber.map((d) => d.valor)}
            rgb="26,187,156"
            height={280}
            label="Recebidos"
          />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-6">
          <h3>Radar comparativo de desempenho</h3>
          <RadarChart labels={radar.labels} datasets={radar.datasets} height={280} />
        </div>

        <div className="panel col-6">
          <h3>Estoque por grupo</h3>
          <ListGroup
            items={(dados.eg.dados || []).map((d) => ({ label: d.label, valores: d.valores }))}
            format={fmtBRL}
          />
        </div>
      </div>
    </div>
  );
}
