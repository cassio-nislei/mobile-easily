/* mock.js — Dados de demonstração (formato idêntico ao retorno real do Firebird).
 * Usado quando o servidor Firebird está offline, para que os painéis funcionem.
 */

function iso(d) {
  return d.toISOString().slice(0, 10);
}

function diasAtras(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return iso(d);
}

function mesFmt(d) {
  const meses = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  return meses[d.getMonth()];
}

// ---------------------------------------------------------------
module.exports = {
  resumo(dataIni, dataFim) {
    return {
      caixa: 18432.5,
      total_entrada: 258910.75,
      total_saida: 197433.2,
      contas_pagar: 84710.35,
      contas_receber: 112340.9,
      vendas: 376854.6,
      os: 42310.0,
      saida_caixa: 15870.0,
      entrada_banco: 218400.0,
      caixa_status: 'CAIXA ABERTO',
      caixa_data: diasAtras(0),
    };
  },

  movimento(dataIni, dataFim) {
    return {
      dados: [
        { label: 'Entradas', valores: 258910.75, rgb: '227,233,235' },
        { label: 'Saídas', valores: 197433.2, rgb: '255,99,71' },
      ],
    };
  },

  vendasMesAtual(dataIni, dataFim) {
    const dados = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - (29 - i));
      const base = 8000 + Math.sin(i / 4) * 5000 + i * 350;
      dados.push({
        dia: `0${d.getDate()}`.slice(-2) + '/' + `0${d.getMonth() + 1}`.slice(-2) + '/' + d.getFullYear(),
        data: iso(d),
        valor: Math.round(base + (Math.random() * 4000 - 2000)),
        rgb: '30,144,255',
      });
    }
    return { dados };
  },

  vendasMesAnterior(dataIni, dataFim) {
    const dados = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setMonth(d.getMonth() - 1);
      d.setDate(d.getDate() - (29 - i));
      const base = 7000 + Math.sin(i / 5) * 4000 + i * 280;
      dados.push({
        dia: `0${d.getDate()}`.slice(-2) + '/' + `0${d.getMonth() + 1}`.slice(-2) + '/' + d.getFullYear(),
        data: iso(d),
        valor: Math.round(base + (Math.random() * 3000 - 1500)),
        rgb: '255,223,0',
      });
    }
    return { dados };
  },

  vendas12Meses() {
    const dados = [];
    for (let m = 11; m >= 0; m--) {
      const d = new Date();
      d.setMonth(d.getMonth() - m);
      dados.push({
        mes: mesFmt(d),
        datas: d.getMonth() + 1,
        ano: d.getFullYear(),
        valores: Math.round(280000 + Math.sin((11 - m) / 2) * 60000 + Math.random() * 80000),
        rgb: m % 2 === 0 ? '82,115,233' : '54,194,207',
      });
    }
    return { dados };
  },

  comprasVendasAno() {
    return {
      dados: [
        { label: 'RESIDUO A RECEBER', valores: 45200, rgb: '224,255,255' },
        { label: 'RESIDUO A PAGAR', valores: 33800, rgb: '250,128,114' },
        { label: 'A RECEBER', valores: 112340.9, rgb: '255,228,196' },
        { label: 'A PAGAR', valores: 84710.35, rgb: '230,230,250' },
        { label: 'RECEBIDO', valores: 689300.0, rgb: '240,255,240' },
        { label: 'PAGO', valores: 524110.0, rgb: '220,220,220' },
      ],
    };
  },

  contasPagar() {
    return {
      pagamentos_hoje: 3210.5,
      qtde_pagas_hoje: 4,
      pagas_hoje: 3210.5,
      pendentes: 84710.35,
      qtde_pendentes: 38,
      atrasadas: 15230.8,
      qtde_atrasadas: 7,
      vencem_hoje: 4300.0,
    };
  },

  contasReceber() {
    return {
      recebidos_hoje: 5830.0,
      qtde_recebidas_hoje: 6,
      recebidas_hoje: 5830.0,
      pendentes: 112340.9,
      qtde_pendentes: 44,
      atrasadas: 21600.5,
      qtde_atrasadas: 9,
      vencem_hoje: 6900.0,
    };
  },

  contasSerie(tipo) {
    const dados = [];
    const fator = tipo === 'pagar' ? 4200 : 5100;
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      dados.push({
        dia: iso(d),
        valor: Math.round(fator + Math.sin((29 - i) / 3) * 2200 + Math.random() * 2000),
      });
    }
    return { dados };
  },

  estoqueGrupos() {
    return {
      dados: [
        { label: 'CARNES BOVINAS', valores: 84213.5, rgb: ' ' },
        { label: 'MIUDOS', valores: 12380.0, rgb: ' ' },
        { label: 'CORTES ESPECIAIS', valores: 5420.75, rgb: ' ' },
        { label: 'SUBPRODUTOS', valores: 9870.0, rgb: ' ' },
        { label: 'CARCACAS', valores: 45620.0, rgb: '' },
      ],
    };
  },

  estoqueGrupo(grupo) {
    const prods = {
      'CARNES BOVINAS': [
        { produto: 'QUARTO TRASEIRO', estoque_inicial: 12000, entradas: 5400, saidas: 3800, estoque_atual: 13600, grupo, tipo: '00' },
        { produto: 'QUARTO DIANTEIRO', estoque_inicial: 9800, entradas: 4600, saidas: 2900, estoque_atual: 11500, grupo, tipo: '00' },
        { produto: 'PONTA DE AGULHA', estoque_inicial: 4100, entradas: 2100, saidas: 1600, estoque_atual: 4600, grupo, tipo: '01' },
      ],
      'MIUDOS': [
        { produto: 'FÍGADO', estoque_inicial: 900, entradas: 400, saidas: 350, estoque_atual: 950, grupo, tipo: '04' },
        { produto: 'LÍNGUA', estoque_inicial: 300, entradas: 150, saidas: 120, estoque_atual: 330, grupo, tipo: '04' },
        { produto: 'TRIPAS', estoque_inicial: 1800, entradas: 900, saidas: 600, estoque_atual: 2100, grupo, tipo: '04' },
      ],
    };
    const dados = prods[grupo] || [
      { produto: `PRODUTO DO GRUPO ${grupo}`, estoque_inicial: 1000, entradas: 500, saidas: 300, estoque_atual: 1200, grupo, tipo: '05' },
    ];
    return { dados };
  },

  carcacas() {
    const dados = [];
    const pecas = ['BANDA 01', 'BANDA 02', 'PONTA DE AGULHA', 'TRASEIRO'];
    for (let i = 0; i < 25; i++) {
      const d = new Date();
      d.setDate(d.getDate() - (i % 5));
      dados.push({
        data: iso(d),
        lote: String(1000 + i).slice(-3),
        seq: i + 1,
        produtor: `PRODUTOR ${String.fromCharCode(65 + (i % 6))}`,
        gado: i % 2 ? 'NELORE' : 'ANGUS',
        banda01: pecas[i % 4],
        peso1: Math.round((220 + Math.random() * 80) * 100) / 100,
        banda02: pecas[(i + 1) % 4],
        peso2: Math.round((210 + Math.random() * 90) * 100) / 100,
      });
    }
    return { dados };
  },

  miudos() {
    const dados = [];
    const prods = [
      { cod: '000011', nome: 'FÍGADO' },
      { cod: '000012', nome: 'LÍNGUA' },
      { cod: '000013', nome: 'TRIPAS' },
      { cod: '000014', nome: 'BUCHO' },
      { cod: '000015', nome: 'RIM' },
      { cod: '000016', nome: 'CORAÇÃO' },
    ];
    for (let i = 0; i < 20; i++) {
      const p = prods[i % prods.length];
      dados.push({
        data: diasAtras(i % 5),
        codigo: i + 1,
        codigoproduto: p.cod,
        produto: p.nome,
        turno: (i % 3) + 1,
        pecas: 5 + i + (i % 7),
        kg: Math.round((30 + Math.sin(i) * 15 + i * 4) * 100) / 100,
        caixas: Math.round((2 + (i % 5)) * 100) / 100,
        status: i % 4 === 0 ? 'B' : 'D',
      });
    }
    return { dados };
  },

  dre(dataIni, dataFim) {
    return {
      dados: [
        { classificacao: '1', tipo: 1, nome_conta: 'RECEITAS DE VENDAS', total: 376854.6, codconta: '000001' },
        { classificacao: '1', tipo: 1, nome_conta: 'RECEITAS FINANCEIRAS', total: 5230.0, codconta: '000002' },
        { classificacao: '2', tipo: 2, nome_conta: 'CUSTO DAS MERCADORIAS', total: -251230.0, codconta: '000010' },
        { classificacao: '2', tipo: 2, nome_conta: 'DESPESAS OPERACIONAIS', total: -68200.0, codconta: '000020' },
        { classificacao: '2', tipo: 2, nome_conta: 'DESPESAS FINANCEIRAS', total: -14230.0, codconta: '000030' },
      ],
    };
  },

  dreConta(conta) {
    const dados = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i * 3);
      dados.push({
        data: iso(d),
        datamov: iso(d),
        tipo: i % 2 ? 'RECEITAS' : 'DESPESAS',
        historico: `Lançamento #${1000 + i}`,
        valor: Math.round((800 + Math.random() * 3000) * 100) / 100,
        conciliar: i % 3 ? 'CONFERIDO' : 'NÃO CONFERIDO',
        banco: 'BANCO DO BRASIL',
        nome_agencia: 'AG. CENTRAL',
        conta: `CONTA ${conta}`,
        documento: String(50000 + i),
      });
    }
    return { dados };
  },

  romaneio(data) {
    const por_hora = [];
    const totalAnimais = 180;
    let acumulado = 0;
    for (let h = 5; h <= 16; h++) {
      const n = h < 7 ? Math.round(8 + Math.random() * 10) : h < 10 ? Math.round(20 + Math.random() * 15) : Math.round(12 + Math.random() * 8);
      acumulado += n;
      const banda1 = Math.round(n * (128 + Math.random() * 6));
      const banda2 = Math.round(n * (130 + Math.random() * 6));
      por_hora.push({
        hora: String(h).padStart(2, '0') + ':00',
        animais: n,
        banda1,
        banda2,
        peso: banda1 + banda2,
      });
    }
    return {
      data,
      resumo: {
        animais: totalAnimais,
        lotes: 6,
        peso_carcaca: totalAnimais * 265,
        peso_real: totalAnimais * 260.5,
      },
      por_hora,
      lotes: [
        { lote: '001', animais: 30, peso: 7900 },
        { lote: '002', animais: 28, peso: 7420 },
        { lote: '003', animais: 32, peso: 8490 },
        { lote: '004', animais: 25, peso: 6625 },
        { lote: '005', animais: 35, peso: 9280 },
        { lote: '006', animais: 30, peso: 7950 },
      ],
    };
  },

  romaneioRealtime() {
    const pontos = [];
    const agora = new Date();
    for (let h = 0; h < 24; h++) {
      if (h < 5 || h > agora.getHours()) {
        pontos.push({ hora: h, animais: 0, banda1: 0, banda2: 0, peso: 0 });
      } else {
        const n = h < 7 ? 6 : h < 10 ? 22 : h < 14 ? 14 : 10;
        const banda1 = Math.round(n * (128 + Math.random() * 6));
        const banda2 = Math.round(n * (130 + Math.random() * 6));
        pontos.push({ hora: h, animais: n, banda1, banda2, peso: banda1 + banda2 });
      }
    }
    return { pontos, agora: agora.toISOString() };
  },

  rendimentoDiario(data) {
    const itens = [
      { descricao: 'PESO DO ABATE DO DIA (PESO VIVO ESTIMADO TOTAL)', peso_esperado: 47820, proporcao_usada: 100, peso_alcancado: 47820, diferenca: 0, perc_alcancado: 100, perc_a_alcancar: 0 },
      { descricao: 'TOTAL MEIAS-CARCAÇAS REAL DO DIA (BANDA 01 + BANDA 02)', peso_esperado: 25494, proporcao_usada: 53.32, peso_alcancado: 25060, diferenca: -434, perc_alcancado: 98.3, perc_a_alcancar: 1.7 },
      { descricao: 'Quarto Traseiro (Sem Aranha)', peso_esperado: 12272, proporcao_usada: 25.66, peso_alcancado: 12480, diferenca: 208, perc_alcancado: 101.7, perc_a_alcancar: -1.7 },
      { descricao: 'Quarto Dianteiro (Bruto)', peso_esperado: 10090, proporcao_usada: 21.1, peso_alcancado: 9850, diferenca: -240, perc_alcancado: 97.6, perc_a_alcancar: 2.4 },
      { descricao: 'Ponta de Agulha / Costelar (Sem Diafragmas)', peso_esperado: 3137, proporcao_usada: 6.56, peso_alcancado: 3050, diferenca: -87, perc_alcancado: 97.2, perc_a_alcancar: 2.8 },
      { descricao: 'Couro Inteiro Fresco', peso_esperado: 3587, proporcao_usada: 7.5, peso_alcancado: 3690, diferenca: 103, perc_alcancado: 102.9, perc_a_alcancar: -2.9 },
      { descricao: 'Sebo/Gordura de Abate (Renda/Toalete)', peso_esperado: 2534, proporcao_usada: 5.3, peso_alcancado: 2410, diferenca: -124, perc_alcancado: 95.1, perc_a_alcancar: 4.9 },
      { descricao: 'Tripas/Intestinos (Lavados e Raspados)', peso_esperado: 956, proporcao_usada: 2.0, peso_alcancado: 1020, diferenca: 64, perc_alcancado: 106.7, perc_a_alcancar: -6.7 },
      { descricao: 'Fígado', peso_esperado: 574, proporcao_usada: 1.2, peso_alcancado: 540, diferenca: -34, perc_alcancado: 94.1, perc_a_alcancar: 5.9 },
    ];
    return { dados: itens };
  },

  rendimentoContrato(codcont) {
    return {
      dados: [
        { descricao: 'PESO DO ABATE (PESO VIVO ESTIMADO)', peso_esperado: 39500, proporcao_usada: 100, peso_alcancado: 39500, diferenca: 0, perc_alcancado: 100, perc_a_alcancar: 0 },
        { descricao: 'TOTAL MEIAS-CARCAÇAS REAL (BANDA 01 + BANDA 02)', peso_esperado: 21060, proporcao_usada: 53.32, peso_alcancado: 20780, diferenca: -280, perc_alcancado: 98.7, perc_a_alcancar: 1.3 },
        { descricao: 'Quarto Traseiro (Sem Aranha)', peso_esperado: 10136, proporcao_usada: 25.66, peso_alcancado: 10300, diferenca: 164, perc_alcancado: 101.6, perc_a_alcancar: -1.6 },
        { descricao: 'Quarto Dianteiro (Bruto)', peso_esperado: 8334, proporcao_usada: 21.1, peso_alcancado: 8120, diferenca: -214, perc_alcancado: 97.4, perc_a_alcancar: 2.6 },
      ],
    };
  },

  parametrosRendimento() {
    return {
      dados: [
        { cod_produto: 'P00001', nome_produto: 'Quarto Traseiro (Sem Aranha)', categoria_produto: 'Carcaças e Quartos', percentual_rendimento: 25.66, peso_estimado_kg: 128.3 },
        { cod_produto: 'P00002', nome_produto: 'Quarto Dianteiro (Bruto)', categoria_produto: 'Carcaças e Quartos', percentual_rendimento: 21.1, peso_estimado_kg: 105.3 },
        { cod_produto: 'P00003', nome_produto: 'Ponta de Agulha / Costelar (Sem Diafragmas)', categoria_produto: 'Carcaças e Quartos', percentual_rendimento: 6.56, peso_estimado_kg: 32.8 },
        { cod_produto: 'P00018', nome_produto: 'Couro Inteiro Fresco', categoria_produto: 'Subprodutos Industriais', percentual_rendimento: 7.5, peso_estimado_kg: 37.5 },
        { cod_produto: 'P00019', nome_produto: 'Sebo/Gordura de Abate (Renda/Toalete)', categoria_produto: 'Subprodutos Industriais', percentual_rendimento: 5.3, peso_estimado_kg: 26.5 },
        { cod_produto: 'P00020', nome_produto: 'Sangue Total Líquido', categoria_produto: 'Subprodutos Industriais', percentual_rendimento: 4.0, peso_estimado_kg: 20.0 },
        { cod_produto: 'P00008', nome_produto: 'Tripas/Intestinos (Lavados e Raspados)', categoria_produto: 'Miúdos Comestíveis', percentual_rendimento: 2.0, peso_estimado_kg: 10.0 },
        { cod_produto: 'P00009', nome_produto: 'Bucho Paulista (Rúmen e Retículo)', categoria_produto: 'Miúdos Comestíveis', percentual_rendimento: 1.6, peso_estimado_kg: 8.0 },
        { cod_produto: 'P00010', nome_produto: 'Fígado', categoria_produto: 'Miúdos Comestíveis', percentual_rendimento: 1.2, peso_estimado_kg: 6.0 },
      ],
    };
  },

  atividades() {
    const dados = [];
    for (let i = 0; i < 15; i++) {
      const d = new Date();
      d.setDate(d.getDate() - (i % 5));
      dados.push({
        data: iso(d),
        total: Math.round((500 + Math.random() * 5000) * 100) / 100,
        codcliente: String(1000 + i),
        codvendedor: String(10 + (i % 5)),
        horario: `${String(8 + (i % 10)).padStart(2, '0')}:${String(15 * (i % 4)).padStart(2, '0')}`,
        situacao: i % 3,
      });
    }
    return { dados };
  },

  // Painel de vendas — resumo do período (nº vendas, ticket médio)
  vendasResumo(dataIni, dataFim) {
    return {
      qtde: 142,
      dias: 22,
      total: 376854.6,
      ticket_medio: Math.round((376854.6 / 142) * 100) / 100,
    };
  },

  // Painel de vendas — vendas por vendedor
  vendasVendedores(dataIni, dataFim) {
    const vendedores = [
      { codigo: '10', nome: 'CARLOS EDUARDO' },
      { codigo: '11', nome: 'MARIA APARECIDA' },
      { codigo: '12', nome: 'JOAO BATISTA' },
      { codigo: '13', nome: 'ANA PAULA' },
      { codigo: '14', nome: 'ROBERTO CARLOS' },
    ];
    const rgbs = ['30,144,255', '26,187,156', '242,112,91', '255,209,102', '153,102,255'];
    return {
      dados: vendedores.map((v, i) => ({
        codigo: v.codigo,
        nome: v.nome,
        qtde: 22 + i * 5 + (i % 3) * 7,
        total: Math.round((68000 + Math.sin(i * 1.3) * 18000 + i * 9400) * 100) / 100,
        rgb: rgbs[i],
      })),
    };
  },

  // Painel de vendas — top clientes do período
  vendasClientes(dataIni, dataFim) {
    const clientes = [
      { codigo: '1000', nome: 'FRIGORIFICO BOM SABOR' },
      { codigo: '1001', nome: 'ACOUGUE CENTRAL LTDA' },
      { codigo: '1002', nome: 'DISTRIBUIDORA VALE VERDE' },
      { codigo: '1003', nome: 'SUPERMERCADO DOIS IRMAOS' },
      { codigo: '1004', nome: 'CHURRASCARIA ESTANCIA' },
      { codigo: '1005', nome: 'MERCADO PACAEMBU' },
      { codigo: '1006', nome: 'CASA DE CARNES OURO' },
      { codigo: '1007', nome: 'REDE BOM PRECO' },
      { codigo: '1008', nome: 'HOTEL FAZENDA RIO CLARO' },
      { codigo: '1009', nome: 'EMPORIO RURAL' },
    ];
    const rgbs = ['30,144,255', '26,187,156', '242,112,91', '255,209,102', '90,142,244', '255,99,71', '75,192,192', '153,102,255', '255,159,64', '54,162,235'];
    return {
      dados: clientes.map((c, i) => ({
        codigo: c.codigo,
        nome: c.nome,
        qtde: 3 + i + (i % 3),
        total: Math.round((42000 - i * 2800 + Math.sin(i) * 3200) * 100) / 100,
        rgb: rgbs[i],
      })),
    };
  },
};
