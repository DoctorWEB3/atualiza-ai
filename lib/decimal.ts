import Decimal from "decimal.js";

// Precisão alta para os produtórios; arredondamento só onde a fonte manda.
Decimal.set({ precision: 60, rounding: Decimal.ROUND_HALF_EVEN });

export { Decimal };
export type D = Decimal;

export const UM = new Decimal(1);
export const CEM = new Decimal(100);

/** Converte taxa percentual em fator: 0,33 -> 1,0033 */
export function fatorDeTaxa(taxaPct: Decimal.Value): Decimal {
  return UM.plus(new Decimal(taxaPct).div(CEM));
}

/** Trunca (sem arredondar) em n casas — regra da B3. */
export function truncar(x: Decimal, casas: number): Decimal {
  return x.toDecimalPlaces(casas, Decimal.ROUND_DOWN);
}

/** Arredonda em n casas pela NBR 5891 (meio para o par). */
export function arredondar(x: Decimal, casas: number): Decimal {
  return x.toDecimalPlaces(casas, Decimal.ROUND_HALF_EVEN);
}

/** Arredonda valores monetários em 2 casas (meio para cima, como as calculadoras oficiais exibem). */
export function reais(x: Decimal): Decimal {
  return x.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}
