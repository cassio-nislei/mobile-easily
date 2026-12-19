/** Helpers for local production dates used by manual weighing. */

/** Returns a local calendar date without timezone conversion. */
export function obterDataLocalISO(data = new Date()): string {
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
}

/** Converts the ISO production date to the ddmm segment in a 20-digit label. */
export function extrairDiaMesDeISO(dataISO: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO);
  if (!partes) throw new Error('Data de produção inválida');
  return `${partes[3]}${partes[2]}`;
}

/** Formats an ISO date for the Portuguese UI without parsing through UTC. */
export function formatarDataISO(dataISO: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : dataISO;
}

/**
 * Formats an ISO date as ddmmyy (day + month + 2-digit year).
 *
 * Ex.: 2026-10-31 -> 311026. É o código exibido na tela de Desossa/Miúdos,
 * que não depende de pedido.
 */
export function formatarDDMMYY(dataISO: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO);
  return partes ? `${partes[3]}${partes[2]}${partes[1].slice(2)}` : '';
}

/**
 * Desloca uma data ISO em N dias (positivo = futuro, negativo = passado).
 * Ex.: 2026-10-31 com -1 -> 2026-10-30.
 */
export function deslocarDataISO(dataISO: string, dias: number): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataISO);
  if (!partes) return dataISO;
  const data = new Date(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  data.setDate(data.getDate() + dias);
  return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(
    data.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * Converte o texto digitado no filtro de data (DD/MM/AAAA) para ISO
 * (YYYY-MM-DD). Devolve null quando o texto não é uma data válida.
 */
export function textoParaDataISO(texto: string): string | null {
  const partes = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!partes) return null;
  const [, dia, mes, ano] = partes;
  const data = new Date(Number(ano), Number(mes) - 1, Number(dia));
  if (
    data.getFullYear() !== Number(ano) ||
    data.getMonth() !== Number(mes) - 1 ||
    data.getDate() !== Number(dia)
  ) {
    return null;
  }
  return `${ano}-${mes}-${dia}`;
}
