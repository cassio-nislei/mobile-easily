import React, { useState, useEffect } from 'react';
import { api, fmtBRL, fmtNum } from '../api';
import { GroupedBar } from '../components/charts';

export default function RendimentoPage() {
  const [tab, setTab] = useState('diario');
  const [data, setData] = useState(() => new Date().toISOString().slice(0, 10));
  const [codcont, setCodcont] = useState('1');
  const [dados, setDados] = useState(null);
  const [params, setParams] = useState(null);

  useEffect(() => {
    let alive = true;
    api.rendimentoParametros().then((p) => alive && setParams(p)).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    const req = tab === 'diario' ? api.rendimentoDiario(data) : api.rendimentoContrato(codcont);
    req.then((d) => alive && setDados(d)).catch(() => alive && setDados(null));
    return () => { alive = false; };
  }, [tab, data, codcont]);

  const rows = (dados && dados.dados) || [];
  const percMedio = rows.length
    ? rows.reduce((s, r) => s + (Number(r.perc_alcancado) || 0), 0) / rows.length
    : 0;

  return (
    <div>
      <div className="page-title">
        <h1>Rendimento de Abate</h1>
        <p>Projeções diárias e por contrato a partir dos scripts de rendimento (SPR_RENDIMENTO_ABATE_DIARIO)</p>
      </div>

      <div className="tabs">
        <button className={'tab-btn' + (tab === 'diario' ? ' active' : '')} onClick={() => setTab('diario')}>Diário</button>
        <button className={'tab-btn' + (tab === 'contrato' ? ' active' : '')} onClick={() => setTab('contrato')}>Contrato</button>
        <button className={'tab-btn' + (tab === 'parametros' ? ' active' : '')} onClick={() => setTab('parametros')}>Parâmetros</button>
      </div>

      {tab === 'parametros' ? (
        <div className="grid">
          <div className="panel col-12">
            <h3>Parâmetros de rendimento (PARAMETRO_RENDIMENTO_ABATE)</h3>
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Produto</th>
                    <th>Categoria</th>
                    <th className="num">% Rendimento</th>
                    <th className="num">Peso estimado (kg)</th>
                  </tr>
                </thead>
                <tbody>
                  {((params && params.dados) || []).map((r, i) => (
                    <tr key={i}>
                      <td>{r.cod_produto}</td>
                      <td>{r.nome_produto}</td>
                      <td><span className="pill info">{r.categoria_produto}</span></td>
                      <td className="num">{fmtNum(r.percentual_rendimento, 2)}%</td>
                      <td className="num">{fmtNum(r.peso_estimado_kg, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div>
          <div className="filter-bar" style={{ background: '#fff', border: '1px solid #e4e4e7', borderRadius: 8 }}>
            {tab === 'diario' ? (
              <>
                <label>Data do abate</label>
                <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
              </>
            ) : (
              <>
                <label>Código do contrato</label>
                <input
                  type="text"
                  value={codcont}
                  onChange={(e) => setCodcont(e.target.value)}
                  style={{ padding: '6px 10px', border: '1px solid #e4e4e7', borderRadius: 6, fontSize: 13, width: 120 }}
                />
              </>
            )}
            <span className="source-tag" style={{ marginLeft: 'auto' }}>
              Meta média alcançada: <strong>{fmtNum(percMedio, 1)}%</strong>
            </span>
          </div>

          <div className="grid">
            <div className="panel col-12">
              <h3>Peso esperado × alcançado — {tab === 'diario' ? 'abate do dia' : `contrato ${codcont}`}</h3>
              <GroupedBar
                labels={rows.map((r) => r.descricao)}
                series={[
                  { label: 'Esperado', data: rows.map((r) => r.peso_esperado), rgb: '30,144,255' },
                  { label: 'Alcançado', data: rows.map((r) => r.peso_alcancado), rgb: '26,187,156' },
                ]}
                height={320}
              />
            </div>
          </div>

          <div className="grid">
            <div className="panel col-12">
              <h3>Detalhe do rendimento</h3>
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Produto / Etapa</th>
                      <th className="num">Proporção usada (%)</th>
                      <th className="num">Esperado (kg)</th>
                      <th className="num">Alcançado (kg)</th>
                      <th className="num">Diferença (kg)</th>
                      <th style={{ width: 160 }}>Meta alcançada</th>
                      <th className="num">% alcançado</th>
                      <th className="num">% a alcançar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td>{r.descricao}</td>
                        <td className="num">{fmtNum(r.proporcao_usada, 2)}</td>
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
                        <td className="num">{fmtNum(r.perc_a_alcancar, 1)}</td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr><td colSpan="8" className="empty">Sem dados para a seleção.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
