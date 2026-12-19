import { useEffect, useState } from 'react';

interface BatteryLevelEvent {
  batteryLevel: number;
}

interface BatterySubscription {
  remove: () => void;
}

interface ExpoBatteryLike {
  getBatteryLevelAsync?: () => Promise<number>;
  addBatteryLevelListener?: (listener: (event: BatteryLevelEvent) => void) => BatterySubscription;
}

/**
 * Loads expo-battery optionally so the UI remains usable before the native
 * module is installed. The initial and unavailable value is deliberately em dash.
 */
function carregarExpoBattery(): ExpoBatteryLike | null {
  try {
    const requireOpcional = eval('require') as (nome: string) => unknown;
    const modulo = requireOpcional('expo-battery') as
      | (ExpoBatteryLike & { default?: ExpoBatteryLike })
      | undefined;
    return modulo?.default ?? modulo ?? null;
  } catch {
    return null;
  }
}

function normalizarPercentual(nivel: number): number {
  return Math.round(Math.min(1, Math.max(0, nivel)) * 100);
}

export function useBattery() {
  const [percentual, setPercentual] = useState<number | null>(null);

  useEffect(() => {
    let ativo = true;
    const bateria = carregarExpoBattery();
    if (!bateria) return () => { ativo = false; };

    const atualizar = (nivel: number) => {
      if (ativo && Number.isFinite(nivel)) setPercentual(normalizarPercentual(nivel));
    };

    bateria.getBatteryLevelAsync?.().then(atualizar).catch(() => undefined);
    const assinatura = bateria.addBatteryLevelListener?.(({ batteryLevel }) => atualizar(batteryLevel));

    return () => {
      ativo = false;
      assinatura?.remove();
    };
  }, []);

  return {
    percentual,
    rotulo: percentual === null ? '—' : `${percentual}%`,
  };
}
