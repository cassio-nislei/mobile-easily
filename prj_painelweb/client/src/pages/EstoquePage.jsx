import React, { useState, useEffect } from 'react';
import { api, fmtBRL, fmtNum, fmtDate } from '../api';
import { DoughnutChart, BarChart, GroupedBar, ListGroup } from '../components/charts';

export default function EstoquePage({ grupo, onBack }) {
  const [estoque, setEstoque] = useState(null);
  const [grupoSel, setGrupoSel] = useState(grupo);
  const [detalhe, setDetalhe] = useState(null);

  // Carrega grupos + carcaças + desossa em uma única chamada (bundle mobile)
  useEffect(() => {
    let alive = true;
    api.dashboardEstoque().then((e) => alive && setEstoque(e)).catch(() => {});
    return () => { alive = false; };
  }, []);

  // Abre o grupo vindo do Dashboard (prop `grupo` muda ao navegar)
  useEffect(() => {
    setGrupoSel(grupo || null);
    setDetalhe(null);
    if (grupo) {
      api.estoqueGrupo(grupo).then((d) => setDetalhe(d)).catch(() => setDetalhe(null));
    }
  }, [grupo]);

  const openGrupo = (label) => {
    setGrupoSel(label);
    setDetalhe(null);
    api.estoqueGrupo(label).then((d) => setDetalhe(d)).catch(() => setDetalhe(null));
  };

  if (!estoque) return <div className="loading"><div className="spinner" /></div>;

  const gruposDados = (estoque.grupos && estoque.grupos.dados) || [];
  const detDados = (detalhe && detalhe.dados) || [];
  const carcaDados = (estoque.carcacas && estoque.carcacas.dados) || [];
  const desossaDados = (estoque.desossa && estoque.desossa.dados) || [];
  const miudosDados = (estoque.miudos && estoque.miudos.dados) || [];

  // Miúdos: agrega kg por produto + totais (tabela MIUDOS)
  const porProduto = {};
  let miudosTotais = { pecas: 0, kg: 0, caixas: 0 };
  miudosDados.forEach((m) => {
    const kg = Number(m.kg) || 0;
    const pecas = Number(m.pecas) || 0;
    const caixas = Number(m.caixas) || 0;
    porProduto[m.produto] = (porProduto[m.produto] || 0) + kg;
    miudosTotais.pecas += pecas;
    miudosTotais.kg += kg;
    miudosTotais.caixas += caixas;
  });
  const miudosProdLabels = Object.keys(porProduto).sort();
  const miudosPorProduto = miudosProdLabels.map((p) => porProduto[p]);

  // Gráfico de barras dos produtos do grupo (inicial × atual)
  const barrasGrupo = detDados.length
    ? {
        labels: detDados.map((r) => r.produto),
        series: [
          { label: 'Estoque inicial', data: detDados.map((r) => r.estoque_inicial), rgb: '227,233,235' },
          { label: 'Estoque atual', data: detDados.map((r) => r.estoque_atual), rgb: '26,187,156' },
        ],
      }
    : null;

  // Carcaças: total de kg por lote
  const porLote = {};
  carcaDados.forEach((c) => {
    const kg = (Number(c.peso1) || 0) + (Number(c.peso2) || 0);
    porLote[c.lote] = (porLote[c.lote] || 0) + kg;
  });
  const lotesOrdenados = Object.keys(porLote).sort();
  const carcaPorLote = {
    labels: lotesOrdenados.map((l) => `Lote ${l}`),
    values: lotesOrdenados.map((l) => porLote[l]),
  };

  // Carcaças: média de peso por gado/raça
  const porGado = {};
  carcaDados.forEach((c) => {
    const kg = (Number(c.peso1) || 0) + (Number(c.peso2) || 0);
    if (!porGado[c.gado]) porGado[c.gado] = { soma: 0, n: 0 };
    porGado[c.gado].soma += kg;
    porGado[c.gado].n += 1;
  });
  const gadoLabels = Object.keys(porGado);
  const gadoMedio = gadoLabels.map((g) => Math.round((porGado[g].soma / porGado[g].n) * 100) / 100);

  // Visualização focada quando um grupo foi selecionado no Dashboard
  if (grupoSel) {
    return (
      <div>
        <div className="page-title">
          <h1>Estoque — {grupoSel}</h1>
          <p>Movimentação de produtos do grupo selecionado.</p>
        </div>

        {barrasGrupo && (
          <div className="grid">
            <div className="panel col-6">
              <h3>Estoque inicial × atual — {grupoSel}</h3>
              <GroupedBar
                labels={barrasGrupo.labels}
                series={barrasGrupo.series}
                height={280}
              />
            </div>
            <div className="panel col-6">
              <h3>Participação no grupo</h3>
              <DoughnutChart
                labels={detDados.map((r) => r.produto)}
                values={detDados.map((r) => r.estoque_atual)}
                height={280}
              />
            </div>
          </div>
        )}

        <div className="grid">
          <div className="panel col-12">
            <h3>Produtos do grupo: {grupoSel}</h3>
            {detDados.length === 0 ? (
              <div className="empty">Sem produtos para o grupo.</div>
            ) : (
              <div className="table-wrap">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th className="num">Estoque inicial</th>
                      <th className="num">Entradas</th>
                      <th className="num">Saídas</th>
                      <th className="num">Estoque atual</th>
                      <th>Tipo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detDados.map((r, i) => (
                      <tr key={i}>
                        <td>{r.produto}</td>
                        <td className="num">{fmtNum(r.estoque_inicial)}</td>
                        <td className="num">{fmtNum(r.entradas)}</td>
                        <td className="num">{fmtNum(r.saidas)}</td>
                        <td className="num"><strong>{fmtNum(r.estoque_atual)}</strong></td>
                        <td>{r.tipo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        <div className="grid">
          <div className="col-12" style={{ display: 'flex', gap: 8 }}>
            {onBack && (
              <button className="btn outline" onClick={onBack}>Voltar ao Dashboard</button>
            )}
            <button className="btn outline" onClick={() => { setGrupoSel(null); setDetalhe(null); }}>
              Ver todos os grupos
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-title">
        <h1>Estoque</h1>
        <p>Estoque por grupo (ESTOQUE_GRUPO), carcaças e desossa (PR_MAPAS_ESTOQUE) e produção de miúdos (MIUDOS)</p>
      </div>

      <div className="grid">
        <div className="panel col-5">
          <h3>Distribuição do estoque por grupo</h3>
          <DoughnutChart
            labels={gruposDados.map((d) => d.label)}
            values={gruposDados.map((d) => d.valores)}
            height={280}
          />
        </div>

        <div className="panel col-7">
          <h3>Estoque por grupo</h3>
          <ListGroup
            items={gruposDados.map((d) => ({ label: d.label, valores: d.valores }))}
            format={fmtBRL}
            onClick={openGrupo}
          />
          <p style={{ marginTop: 10, fontSize: 12, color: '#95a5a6' }}>
            Clique em um grupo para ver o detalhe com gráficos.
          </p>
        </div>
      </div>

      <div className="grid">
        <div className="panel col-6">
          <h3>{grupoSel ? `Produtos do grupo: ${grupoSel}` : 'Selecione um grupo para ver os produtos'}</h3>
          {barrasGrupo ? (
            <GroupedBar
              labels={barrasGrupo.labels}
              series={barrasGrupo.series}
              height={260}
            />
          ) : (
            <div className="empty">Clique em um grupo na lista ao lado.</div>
          )}
        </div>

        <div className="panel col-6">
          <h3>Carcaças — kg por lote</h3>
          {carcaPorLote.labels.length ? (
            <BarChart
              labels={carcaPorLote.labels}
              values={carcaPorLote.values}
              rgb="255,159,64"
              height={260}
              label="kg"
            />
          ) : (
            <div className="empty">Sem carcaças registradas.</div>
          )}
        </div>
      </div>

      <div className="grid">
        <div className="panel col-5">
          <h3>Peso médio por tipo de gado</h3>
          {gadoLabels.length ? (
            <DoughnutChart
              labels={gadoLabels}
              values={gadoMedio}
              height={260}
            />
          ) : (
            <div className="empty">Sem dados de gado.</div>
          )}
        </div>

        <div className="panel col-7">
          <h3>Produtos do grupo selecionado</h3>
          {detDados.length === 0 ? (
            <div className="empty">Clique em um grupo na lista ao lado.</div>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th className="num">Estoque inicial</th>
                    <th className="num">Entradas</th>
                    <th className="num">Saídas</th>
                    <th className="num">Estoque atual</th>
                    <th>Tipo</th>
                  </tr>
                </thead>
                <tbody>
                  {detDados.map((r, i) => (
                    <tr key={i}>
                      <td>{r.produto}</td>
                      <td className="num">{fmtNum(r.estoque_inicial)}</td>
                      <td className="num">{fmtNum(r.entradas)}</td>
                      <td className="num">{fmtNum(r.saidas)}</td>
                      <td className="num"><strong>{fmtNum(r.estoque_atual)}</strong></td>
                      <td>{r.tipo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Carcaças em estoque (PR_MAPAS_ESTOQUE)</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Lote</th>
                  <th>Seq</th>
                  <th>Produtor</th>
                  <th>Gado</th>
                  <th>Banda 01</th>
                  <th className="num">Peso 1 (kg)</th>
                  <th>Banda 02</th>
                  <th className="num">Peso 2 (kg)</th>
                </tr>
              </thead>
              <tbody>
                {carcaDados.map((r, i) => (
                  <tr key={i}>
                    <td>{fmtDate(r.data)}</td>
                    <td>{r.lote}</td>
                    <td>{r.seq}</td>
                    <td>{r.produtor}</td>
                    <td>{r.gado}</td>
                    <td>{r.banda01}</td>
                    <td className="num">{fmtNum(r.peso1)}</td>
                    <td>{r.banda02}</td>
                    <td className="num">{fmtNum(r.peso2)}</td>
                  </tr>
                ))}
                {carcaDados.length === 0 && (
                  <tr><td colSpan="9" className="empty">Sem carcaças registradas.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Produção de desossa (PR_MAPAS_ESTOQUE)</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Lote</th>
                  <th>Seq</th>
                  <th>Produtor</th>
                  <th>Gado</th>
                  <th>Banda 01</th>
                  <th className="num">Peso 1 (kg)</th>
                  <th>Banda 02</th>
                  <th className="num">Peso 2 (kg)</th>
                </tr>
              </thead>
              <tbody>
                {desossaDados.map((r, i) => (
                  <tr key={i}>
                    <td>{fmtDate(r.data)}</td>
                    <td>{r.lote}</td>
                    <td>{r.seq}</td>
                    <td>{r.produtor}</td>
                    <td>{r.gado}</td>
                    <td>{r.banda01}</td>
                    <td className="num">{fmtNum(r.peso1)}</td>
                    <td>{r.banda02}</td>
                    <td className="num">{fmtNum(r.peso2)}</td>
                  </tr>
                ))}
                {desossaDados.length === 0 && (
                  <tr><td colSpan="9" className="empty">Sem registros de desossa.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid">
        <div className="panel col-6">
          <h3>Miúdos — kg por produto</h3>
          {miudosProdLabels.length ? (
            <BarChart
              labels={miudosProdLabels}
              values={miudosPorProduto}
              rgb="153,102,255"
              height={260}
              label="kg"
            />
          ) : (
            <div className="empty">Sem registros de miúdos.</div>
          )}
        </div>

        <div className="panel col-6">
          <h3>Totais de miúdos</h3>
          {miudosDados.length ? (
            <div className="table-wrap">
              <table className="data">
                <tbody>
                  <tr>
                    <td>Peças (QTDEPC)</td>
                    <td className="num"><strong>{fmtNum(miudosTotais.pecas)}</strong></td>
                  </tr>
                  <tr>
                    <td>Peso (kg)</td>
                    <td className="num"><strong>{fmtNum(miudosTotais.kg, 2)}</strong></td>
                  </tr>
                  <tr>
                    <td>Caixas (QTDECX)</td>
                    <td className="num"><strong>{fmtNum(miudosTotais.caixas)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty">Sem registros de miúdos.</div>
          )}
        </div>
      </div>

      <div className="grid">
        <div className="panel col-12">
          <h3>Produção de miúdos (MIUDOS)</h3>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Cód.</th>
                  <th>Produto</th>
                  <th className="num">Peças</th>
                  <th className="num">Kg</th>
                  <th className="num">Caixas</th>
                  <th>Turno</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {miudosDados.map((r, i) => (
                  <tr key={i}>
                    <td>{fmtDate(r.data)}</td>
                    <td>{r.codigoproduto}</td>
                    <td>{r.produto}</td>
                    <td className="num">{fmtNum(r.pecas)}</td>
                    <td className="num">{fmtNum(r.kg, 2)}</td>
                    <td className="num">{fmtNum(r.caixas)}</td>
                    <td>{r.turno}</td>
                    <td>{r.status}</td>
                  </tr>
                ))}
                {miudosDados.length === 0 && (
                  <tr><td colSpan="8" className="empty">Sem registros de miúdos.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
