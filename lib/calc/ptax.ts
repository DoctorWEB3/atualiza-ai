import { Decimal } from "../decimal";
import { ErroEntrada, type DataISO } from "../datas";
import type { Series } from "../series/store";

export type Moeda = "USD" | "EUR";
export type Tipo = "compra" | "venda";

const ID: Record<Moeda, Record<Tipo, string>> = {
  USD: { compra: "ptax_usd_compra", venda: "ptax_usd_venda" },
  EUR: { compra: "ptax_eur_compra", venda: "ptax_eur_venda" },
};

/** PTAX do dia; se não houver (fim de semana, feriado), a do último dia útil anterior. */
export function cotacaoPtax(series: Series, moeda: Moeda, tipo: Tipo, data: DataISO) {
  const id = ID[moeda]?.[tipo];
  if (!id) throw new ErroEntrada("moeda deve ser USD ou EUR; tipo, compra ou venda");
  const c = series.diarioOuAnterior(id, data);
  return {
    moeda,
    tipo,
    dataSolicitada: data,
    dataCotacao: c.data,
    cotacao: c.valor.toString(),
    aviso: c.data !== data ? "Sem PTAX na data: usada a do último dia útil anterior." : undefined,
  };
}

export function converter(valor: Decimal.Value, cotacao: Decimal.Value, sentido: "para_reais" | "de_reais") {
  const v = new Decimal(valor);
  const c = new Decimal(cotacao);
  return sentido === "para_reais" ? v.mul(c) : v.div(c);
}
