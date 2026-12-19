import React, { useState, useEffect } from 'react';
import { api, fmtBRL } from '../api';
import { GroupedBar } from '../components/charts';

export default function DrePage({ dataIni, dataFim }) {
  const [dre, setDre] = useState(null);
  const [contaSel, setContaSel] = useState(null);
  const [det, setDet] = useState(null);

  useEffect(() => {
    let alive = true;
    setContaSel(null);
    setDet(null);
    api.dre(dataIni, dataFim)
      .then((d) => alive && setDre(d))
      .catch(() => {});
    return () => { alive = false; };
  }, [dataIni, dataFim]);

  const openConta = async (c) => {
    setContaSel(c);
    setDet(null);
    try {
      const d = await api.dreConta(c.codconta, dataIni, dataFim);
      setDet(d);
    } catch (e) {
      setDet({ dados: [] });
    }
  };

  if (!dre) return <div className="loading"><div className="spinner" /></div>;

  const rows = dre.dados || [];

  // Agrupa por classificação para o gráfico e para os totais
  const classes = {};
  rows.forEach((r) => {
    if (!classes[r.classificacao]) classes[r.classificacao] = { total: 0, contas: [] };
    classes[r.classificacao].total += Number(r.total) || 0;
    classes[r.classificacao].contas.push(r);
  });

  const classLabels = Object.keys(classes);
  const classTotal = (c) => classes[c].total;

  const detDados = (det && det.dados) || [];
  const tipoLabel = (t) => (t === 'RECEITAS' ? 'Receita' : t === 'DESPESAS' ? 'Despesa' : String(t));

  return (
    <div>
      <div className="page-title">
        <h1>DRE — Demonstrativo de Resultados</h1>
        <p>Despesas e receitas por conta (C000042 + C000044), clique numa conta para ver o detalhe</p>
      </div>

      <div className="grid">
        <div className="panel col-5">
          <h3>Resultado por classificação</h3>
          <GroupedBar
            labels={classLabels.map((c) => `Classe ${c}`)}
            series={[{ label: 'Total (R$)', data: classLabels.map(classTotal), rgb: '82,115,233' }]}
            height={260}
          />
        </div>

        <div className="panel col-7">
          <h3>Contas do período ({String(dataIni).slice(0, 10)} a {String(dataFim).slice(0, 10)})</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Classificação</th>
                  <th>Tipo</th>
                  <th>Conta</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {classLabels.map((c) => (
                  <React.Fragment key={c}>
                    <tr style={{ background: '#f7f9fb' }}>
                      <td colSpan={3}><strong>Classificação {c} — Subtotal</strong></td>
                      <td className="num"><strong>{fmtBRL(classTotal(c))}</strong></td>
                    </tr>
                    {classes[c].contas.map((r, i) => (
                      <tr key={i}>
                        <td>{r.classificacao}</td>
                        <td>{tipoLabel(r.tipo)}</td>
                        <td>
                          <a onClick={() => openConta(r)} title="Ver lançamentos">
                            {r.nome_conta} <small>({r.codconta})</small>
                          </a>
                        </td>
                        <td className="num" style={{ color: (r.total || 0) < 0 ? '#e74c3c' : '#27ae60' }}>
                          {fmtBRL(r.total)}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: '2px solid #e4e4e7' }}>
                  <td colSpan={3}><strong>Resultado (Receitas − Despesas)</strong></td>
                  <td className="num">
                    <strong style={{ color: classLabels.reduce((s, c) => s + classTotal(c), 0) < 0 ? '#e74c3c' : '#27ae60' }}>
                      {fmtBRL(classLabels.reduce((s, c) => s + classTotal(c), 0))}
                    </strong>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>

      {contaSel && (
        <div className="grid">
          <div className="panel col-12">
            <h3>
              Lançamentos — {contaSel.nome_conta} ({contaSel.codconta})
            </h3>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Data</th>
                    <th>Data mov.</th>
                    <th>Tipo</th>
                    <th>Histórico</th>
                    <th className="num">Valor</th>
                    <th>Conciliação</th>
                    <th>Banco</th>
                    <th>Agência</th>
                    <th>Documento</th>
                  </tr>
                </thead>
                <tbody>
                  {detDados.map((r, i) => (
                    <tr key={i}>
                      <td>{String(r.data).slice(0, 10)}</td>
                      <td>{String(r.datamov || r.data).slice(0, 10)}</td>
                      <td>{tipoLabel(r.tipo)}</td>
                      <td>{r.historico}</td>
                      <td className="num" style={{ color: (r.valor || 0) < 0 ? '#e74c3c' : '#27ae60' }}>
                        {fmtBRL(r.valor)}
                      </td>
                      <td>
                        <span className={`pill ${String(r.conciliar || r.conciliacao || '').includes('CONFERIDO') ? 'ok' : 'warn'}`}>
                          {r.conciliar || r.conciliacao || '—'}
                        </span>
                      </td>
                      <td>{r.banco || '—'}</td>
                      <td>{r.nome_agencia || '—'}</td>
                      <td>{r.documento || '—'}</td>
                    </tr>
                  ))}
                  {detDados.length === 0 && (
                    <tr><td colSpan="9" className="empty">Nenhum lançamento para a conta.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
