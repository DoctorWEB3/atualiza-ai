import { Decimal } from "../decimal";
import { ErroEntrada, ehDiaUtil, somarDias, type DataISO } from "../datas";
import type { Series } from "../series/store";

export type Moeda = "USD" | "EUR";
export type Tipo = "compra" | "venda";

const ID: Record<Moeda, Record<Tipo, string>> = {
  USD: { compra: "ptax_usd_compra", venda: "ptax_usd_venda" },
  EUR: { compra: "ptax_eur_compra", venda: "ptax_eur_venda" },
};

/**
 * PTAX do dia; em fim de semana ou feriado, a do último dia útil anterior.
 * Dia útil sem cotação lança ErroDados: nunca devolve cotação velha em silêncio.
 */
export function cotacaoPtax(series: Series, moeda: Moeda, tipo: Tipo, data: DataISO) {
  const id = ID[moeda]?.[tipo];
  if (!id) throw new ErroEntrada("moeda deve ser USD ou EUR; tipo, compra ou venda");
  const c = buscar(series, id, data);
  return {
    moeda,
    tipo,
    dataSolicitada: data,
    dataCotacao: c.data,
    cotacao: c.valor.toString(),
    aviso: c.data !== data ? "Sem PTAX na data: usada a do último dia útil anterior." : undefined,
  };
}

function buscar(series: Series, id: string, data: DataISO): { data: DataISO; valor: Decimal } {
  let d = data;
  for (;;) {
    const valor = series.diario(id, d);
    if (valor) return { data: d, valor };
    if (ehDiaUtil(d)) break;
    d = somarDias(d, -1);
  }
  const ultima = series.ultimaData(id);
  const base = d === data ? "" : ` (usa a cotação de ${d})`;
  const motivo = !ultima || d > ultima ? `ainda não disponível; último dado: ${ultima ?? "nenhum"}` : "não consta na série do Banco Central.";
  throw series.semDado(id, d, `PTAX de ${data}${base} ${motivo}`);
}

export function converter(valor: Decimal.Value, cotacao: Decimal.Value, sentido: "para_reais" | "de_reais") {
  const v = new Decimal(valor);
  const c = new Decimal(cotacao);
  return sentido === "para_reais" ? v.mul(c) : v.div(c);
}
