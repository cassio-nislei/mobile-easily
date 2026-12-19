import React, { useState, useEffect } from 'react';
import { api, fmtBRL, fmtNum } from '../api';
import { LineChart, DoughnutChart, ListGroup } from '../components/charts';

export default function Dashboard3({ dataIni, dataFim }) {
  const [dados, setDados] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      api.resumo(dataIni, dataFim),
      api.vendasMesAtual(dataIni, dataFim),
      api.contasPagar(),
      api.contasReceber(),
      api.estoqueGrupos(),
      api.rendimentoDiario(),
    ])
      .then(([res, ma, cp, cr, eg, rd]) => alive && setDados({ res, ma, cp, cr, eg, rd }))
      .catch(() => {});
    return () => { alive = false; };
  }, [dataIni, dataFim]);

  if (!dados) return <div className="loading"><div className="spinner" /></div>;

  const res = dados.res;

  // "Linha de total de pontos" — vendas acumuladas do período
  let acc = 0;
  const acumulado = (dados.ma.dados || []).map((d) => {
    acc += Number(d.valor) || 0;
    return { label: d.dia, valor: acc };
  });

  const kpis = [
    { titulo: 'Vendas', valor: fmtBRL(res.vendas), sub: 'Movimento de vendas', cor: 'primary', icono: '🛒' },
    { titulo: 'Entradas', valor: fmtBRL((res.entrada_banco || 0) + (res.caixa || 0)), sub: 'Total entrado no período', cor: 'secondary', icono: '⬆' },
    { titulo: 'Saídas', valor: fmtBRL(res.total_saida), sub: 'Total saído no período', cor: 'danger', icono: '⬇' },
    { titulo: 'Caixa', valor: fmtBRL(res.caixa), sub: res.caixa_status, cor: 'warning', icono: '💰' },
  ];

  // Projeção de rendimento do dia (scripts de rendimento de abate)
  const rd = dados.rd.dados || [];
  const percMedio = rd.length
    ? rd.reduce((s, r) => s + (Number(r.perc_alcancado) || 0), 0) / rd.length
    : 0;

  return (
    <div>
      <div className="page-title">
        <h1>Indicadores</h1>
        <p>Pontos acumulados, entradas × saídas, médias e projeção de rendimento de abate</p>
      </div>

      <div className="kpi-row">
        {kpis.map((k, i) => (
          <div className={`box ${k.cor}`} key={i}>
            <span className="count_top">{k.icono} {k.titulo}</span>
            <div className="count">{k.valor}</div>
            <div className="count_bottom">{k.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid">
        <div className="panel col-6">
          <h3>Linha Total de Pontos — Vendas acumuladas do período</h3>
          <LineChart
            labels={acumulado.map((d) => d.label)}
            datasets={[{
              label: 'Vendas acumuladas',
              data: acumulado.map((d) => d.valor),
              borderColor: 'rgba(30,144,255,1)',
              backgroundColor: 'rgba(30,144,255,0.10)',
              fill: true,
              tension: 0.3,
              pointRadius: 2,
            }]}
            height={280}
          />
        </div>

        <div className="panel col-6">
          <h3>Entradas × Saídas do período</h3>
          <DoughnutChart
            labels={['Entradas', 'Saídas']}
            values={[(res.entrada_banco || 0) + (res.caixa || 0), res.total_saida]}
            rgbs={['26,187,156', '242,112,91']}
            height={280}
            cutout="72%"
            rotation={-90}
            circumference={180}
          />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-4">
          <h3>Contas a Pagar</h3>
          <DoughnutChart
            labels={['Pagas hoje', 'Pendentes', 'Atrasadas']}
            values={[dados.cp.pagas_hoje, dados.cp.pendentes, dados.cp.atrasadas]}
            rgbs={['26,187,156', '255,209,102', '242,112,91']}
            height={260}
          />
        </div>

        <div className="panel col-4">
          <h3>Contas a Receber</h3>
          <DoughnutChart
            labels={['Recebidas hoje', 'Pendentes', 'Atrasadas']}
            values={[dados.cr.recebidas_hoje, dados.cr.pendentes, dados.cr.atrasadas]}
            rgbs={['30,144,255', '255,209,102', '242,112,91']}
            height={260}
          />
        </div>

        <div className="panel col-4">
          <h3>Médias de Estoque</h3>
          <ListGroup
            items={(dados.eg.dados || []).map((d) => ({ label: d.label, valores: d.valores }))}
            format={fmtBRL}
          />
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Projeção de Rendimento de Abate — hoje ({fmtNum(percMedio, 1)}% de meta alcançada)</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Produto / Etapa</th>
                  <th className="num">Esperado (kg)</th>
                  <th className="num">Alcançado (kg)</th>
                  <th className="num">Diferença (kg)</th>
                  <th style={{ width: 160 }}>Meta alcançada</th>
                  <th className="num">%</th>
                </tr>
              </thead>
              <tbody>
                {rd.map((r, i) => (
                  <tr key={i}>
                    <td>{r.descricao}</td>
                    <td className="num">{fmtNum(r.peso_esperado)}</td>
                    <td className="num">{fmtNum(r.peso_alcancado)}</td>
                    <td className="num" style={{ color: (r.diferenca || 0) < 0 ? '#e74c3c' : '#27ae60' }}>
                      {fmtNum(r.diferenca)}
                    </td>
                    <td>
                      <div className={`progress ${r.perc_alcancado >= 100 ? '' : r.perc_alcancado >= 95 ? 'warn' : 'bad'}`}>
                        <div style={{ width: `${Math.min(100, Number(r.perc_alcancado) || 0)}%` }} />
                      </div>
                    </td>
                    <td className="num">{fmtNum(r.perc_alcancado, 1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
