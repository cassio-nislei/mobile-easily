import React, { useState, useEffect } from 'react';
import { api, fmtBRL, fmtNum, fmtDate } from '../api';
import { LineChart, DoughnutChart } from '../components/charts';

export default function ContasPage() {
  const [tab, setTab] = useState('pagar');
  const [dados, setDados] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.contasPagar(),
      api.contasReceber(),
      api.contasPagarSerie(),
      api.contasReceberSerie(),
    ])
      .then(([cp, cr, cps, crs]) => alive && setDados({ cp, cr, cps, crs }))
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!dados) return <div className="loading"><div className="spinner" /></div>;

  const isPagar = tab === 'pagar';
  const d = isPagar ? dados.cp : dados.cr;
  const serie = isPagar ? (dados.cps.dados || []) : (dados.crs.dados || []);
  const serieRgb = isPagar ? '242,112,91' : '26,187,156';
  const nomeTitulo = isPagar ? 'Contas a Pagar' : 'Contas a Receber';

  const cards = [
    {
      titulo: isPagar ? 'Pagamentos de hoje' : 'Recebimentos de hoje',
      valor: fmtBRL(isPagar ? d.pagamentos_hoje : d.recebidos_hoje),
      sub: 'Valor movimentado hoje',
      cor: 'primary',
    },
    {
      titulo: isPagar ? 'Pagas hoje' : 'Recebidas hoje',
      valor: fmtNum(isPagar ? d.qtde_pagas_hoje : d.qtde_recebidas_hoje),
      sub: fmtBRL(isPagar ? d.pagas_hoje : d.recebidas_hoje),
      cor: 'secondary',
    },
    {
      titulo: 'Pendentes',
      valor: fmtBRL(d.pendentes),
      sub: `${fmtNum(d.qtde_pendentes)} contas a vencer`,
      cor: 'warning',
    },
    {
      titulo: 'Atrasadas',
      valor: fmtBRL(d.atrasadas),
      sub: `${fmtNum(d.qtde_atrasadas)} contas em atraso`,
      cor: 'danger',
    },
    {
      titulo: 'Vencem hoje',
      valor: fmtBRL(d.vencem_hoje),
      sub: 'A vencer no dia',
      cor: 'secondary',
    },
  ];

  return (
    <div>
      <div className="page-title">
        <h1>Contas a Pagar / Receber</h1>
        <p>Acompanhamento de pagamentos e recebimentos de hoje, pendentes e atrasados</p>
      </div>

      <div className="tabs">
        <button className={'tab-btn' + (isPagar ? ' active' : '')} onClick={() => setTab('pagar')}>Contas a Pagar</button>
        <button className={'tab-btn' + (!isPagar ? ' active' : '')} onClick={() => setTab('receber')}>Contas a Receber</button>
      </div>

      <div className="kpi-row">
        {cards.map((c, i) => (
          <div className={`box ${c.cor}`} key={i}>
            <span className="count_top">{c.titulo}</span>
            <div className="count">{c.valor}</div>
            <div className="count_bottom">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid">
        <div className="panel col-6">
          <h3>{isPagar ? 'Pagamentos' : 'Recebimentos'} — últimos 30 dias</h3>
          <LineChart
            labels={serie.map((s) => fmtDate(s.dia))}
            datasets={[{
              label: isPagar ? 'Pago (R$)' : 'Recebido (R$)',
              data: serie.map((s) => s.valor),
              borderColor: `rgba(${serieRgb},1)`,
              backgroundColor: `rgba(${serieRgb},0.10)`,
              fill: true,
              tension: 0.3,
              pointRadius: 2,
            }]}
            height={280}
          />
        </div>

        <div className="panel col-6">
          <h3>Composição — hoje / pendentes / atrasadas</h3>
          <DoughnutChart
            labels={[isPagar ? 'Pagas hoje' : 'Recebidas hoje', 'Pendentes', 'Atrasadas']}
            values={[isPagar ? d.pagas_hoje : d.recebidas_hoje, d.pendentes, d.atrasadas]}
            rgbs={[isPagar ? '26,187,156' : '30,144,255', '255,209,102', '242,112,91']}
            height={280}
          />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Detalhe — {nomeTitulo}</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Indicador</th>
                  <th className="num">Valor</th>
                  <th className="num">Quantidade</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{isPagar ? 'Pagas hoje' : 'Recebidas hoje'}</td>
                  <td className="num">{fmtBRL(isPagar ? d.pagas_hoje : d.recebidas_hoje)}</td>
                  <td className="num">{fmtNum(isPagar ? d.qtde_pagas_hoje : d.qtde_recebidas_hoje)}</td>
                </tr>
                <tr>
                  <td>Pendentes (vencem a partir de hoje)</td>
                  <td className="num">{fmtBRL(d.pendentes)}</td>
                  <td className="num">{fmtNum(d.qtde_pendentes)}</td>
                </tr>
                <tr>
                  <td>Atrasadas</td>
                  <td className="num">{fmtBRL(d.atrasadas)}</td>
                  <td className="num">{fmtNum(d.qtde_atrasadas)}</td>
                </tr>
                <tr>
                  <td>Vencem hoje</td>
                  <td className="num">{fmtBRL(d.vencem_hoje)}</td>
                  <td className="num">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
