/**
 * Parser da etiqueta impressa pela balança — padrão interno de 20 dígitos
 * lido pelo scanner de código de barras do app.
 *
 * Layout (exemplo: 00001701179023091538):
 *
 *   000017  01    1790    2309    1538
 *   ──────  ──    ────    ────    ────
 *   1-6     7-8   9-12    13-16   17-20
 *   código  qtde  peso    data    aleatório
 *   do            com 2   de      (garante
 *   produto      casas   produ-  código
 *                        ção,    único)
 *                        sem o
 *                        ano
 *
 * - Peso: 1790 = 17,90 kg (dígitos 9-12, duas casas decimais).
 * - Data de produção: 2309 = 23/09, completada com o ANO ATUAL do
 *   dispositivo (o rótulo não carrega o ano).
 * - Aleatório (17-20): sufixo que impede duas etiquetas iguais; não é
 *   usado para busca, apenas garante unicidade.
 *
 * `interpretarEtiquetaBalanca` devolve null quando o código não bate com
 * o padrão (tamanho errado, caracteres não numéricos, data inválida) —
 * a tela decide o que mostrar ao usuário nesse caso.
 */

/** Campos extraídos da etiqueta da balança (20 dígitos). */
export interface EtiquetaBalanca {
  /** Código do produto (posições 1-6), como gravado em C000025.CODIGO. */
  CODPRODUTO: string;
  /** Quantidade de peças da etiqueta (posições 7-8). */
  QTDE: number;
  /** Peso em kg (posições 9-12, duas casas decimais). */
  PESOKG: number;
  /** Data de produção em ISO yyyy-mm-dd (posições 13-16 = dia/mês, ano atual). */
  DATAPRODUCAO: string;
  /** Sufixo aleatório que torna o código único (posições 17-20). */
  ALEATORIO: string;
}

/**
 * Interpreta o código lido pelo scanner. Aceita espaços/quebras ao redor
 * (scanners de teclado costumam enviar um Enter no fim) e devolve os
 * campos da etiqueta, ou null se o código não seguir o padrão.
 */
export function interpretarEtiquetaBalanca(codigo: string): EtiquetaBalanca | null {
  const limpo = codigo.trim();
  // Padrão atual de 22 dígitos (ddmmaa na data) ou o compatível de 20
  // dígitos (dd/mm, sem ano — completado com o ano atual).
  if (!/^\d{20}$/.test(limpo) && !/^\d{22}$/.test(limpo)) return null;

  const codProduto = limpo.slice(0, 6);
  const qtde = Number(limpo.slice(6, 8));
  const pesoBruto = Number(limpo.slice(8, 12)); // 1874 -> 18,74 kg
  const aleatorio = limpo.slice(-4);

  // Data de produção: 22 dígitos = ddmmaa (ex: 200826 = 20/08/2026);
  // 20 dígitos = dd/mm, completada com o ano atual (ex: 2309 = 23/09).
  let dia: number, mes: number, ano: number;
  if (limpo.length === 22) {
    dia = Number(limpo.slice(12, 14));
    mes = Number(limpo.slice(14, 16));
    // Ano de 2 dígitos: 26 -> 2026 (o rótulo não carrega o século).
    ano = Number(limpo.slice(16, 18)) + 2000;
  } else {
    dia = Number(limpo.slice(12, 14));
    mes = Number(limpo.slice(14, 16));
    ano = new Date().getFullYear();
  }

  // Valida dia/mês/ano reais — rejeita 32/09, 31/02, 00/09, ano 0000 etc.
  const data = new Date(ano, mes - 1, dia);
  if (
    !Number.isFinite(ano) ||
    data.getFullYear() !== ano ||
    data.getMonth() !== mes - 1 ||
    data.getDate() !== dia
  ) {
    return null;
  }
  const dataProducao = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;

  return {
    CODPRODUTO: codProduto,
    QTDE: qtde,
    PESOKG: pesoBruto / 100,
    DATAPRODUCAO: dataProducao,
    ALEATORIO: aleatorio,
  };
}
