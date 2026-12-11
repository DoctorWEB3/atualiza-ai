import { Decimal, UM, fatorDeTaxa } from "../decimal";
import { ErroEntrada, diasNoMes, diasUteis, type DataISO } from "../datas";
import type { Series } from "../series/store";
import type { LinhaMemoria, ResultadoFator } from "./tipos";

/** Mesmo dia do mês anterior; se não existir, o último dia daquele mês. */
function mesAnterior(d: DataISO): DataISO {
  let a = Number(d.slice(0, 4));
  let m = Number(d.slice(5, 7)) - 1;
  if (m === 0) {
    m = 12;
    a--;
  }
  const dia = Math.min(Number(d.slice(8, 10)), diasNoMes(a, m));
  return `${a}-${String(m).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function mesSeguinte(d: DataISO): DataISO {
  let a = Number(d.slice(0, 4));
  let m = Number(d.slice(5, 7)) + 1;
  if (m === 13) {
    m = 1;
    a++;
  }
  const dia = Math.min(Number(d.slice(8, 10)), diasNoMes(a, m));
  return `${a}-${String(m).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/**
 * Correção pela TR.
 * ancora "final" (padrão, igual à Calculadora do Cidadão): conta períodos mensais cheios
 * para trás a partir da data final; a fração inicial usa a TR do período que começa na
 * data inicial, elevada a (dias úteis da fração / dias úteis do período).
 * ancora "inicial" (critério B3): períodos cheios a partir da data inicial; a fração final
 * usa a TR do período que começa no último aniversário, pro rata dias úteis.
 */
export function fatorTR(series: Series, ini: DataISO, fim: DataISO, ancora: "final" | "inicial" = "final"): ResultadoFator {
  if (fim <= ini) throw new ErroEntrada("data_final deve ser posterior à data_inicial");
  const memoria: LinhaMemoria[] = [];
  let acc = UM;

  const cheio = (inicio: DataISO) => {
    const p = series.periodo("tr", inicio);
    const f = fatorDeTaxa(p.valor);
    acc = acc.mul(f);
    memoria.push({ periodo: `${p.inicio} a ${p.fim}`, taxa: p.valor.toString(), fator: f.toDecimalPlaces(10).toString(), fatorAcumulado: acc.toDecimalPlaces(10).toString() });
  };
  const fracao = (inicio: DataISO, ate: DataISO) => {
    const p = series.periodo("tr", inicio);
    const dup = diasUteis(inicio, ate);
    const dut = diasUteis(p.inicio, p.fim);
    if (dup === 0) return;
    const f = fatorDeTaxa(p.valor).pow(new Decimal(dup).div(dut));
    acc = acc.mul(f);
    memoria.push({ periodo: `${inicio} a ${ate}`, taxa: p.valor.toString(), fator: f.toDecimalPlaces(10).toString(), fatorAcumulado: acc.toDecimalPlaces(10).toString(), observacao: `pro rata ${dup}/${dut} dias úteis` });
  };

  if (ancora === "final") {
    const inicios: DataISO[] = [];
    let d = fim;
    while (mesAnterior(d) >= ini) {
      d = mesAnterior(d);
      inicios.unshift(d);
    }
    if (d > ini) fracao(ini, d);
    for (const s of inicios) cheio(s);
  } else {
    let d = ini;
    while (mesSeguinte(d) <= fim) {
      cheio(d);
      d = mesSeguinte(d);
    }
    if (d < fim) fracao(d, fim);
  }
  return { fator: acc.toString(), memoria, avisos: [] };
}
