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
