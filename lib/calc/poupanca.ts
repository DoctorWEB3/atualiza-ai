import { UM, fatorDeTaxa } from "../decimal";
import { ErroEntrada, somarMeses, type DataISO } from "../datas";
import type { Series } from "../series/store";
import type { LinhaMemoria, ResultadoFator } from "./tipos";

/**
 * Rendimento da poupança: credita só no aniversário, encadeando os períodos mensais.
 * Depósitos nos dias 29, 30 e 31 fazem aniversário no dia 1º do mês seguinte.
 * Até 03/05/2012 usa a regra antiga (SGS 25); a partir de 04/05/2012, a nova (SGS 195).
 */
export function fatorPoupanca(series: Series, ini: DataISO, fim: DataISO): ResultadoFator {
  if (fim <= ini) throw new ErroEntrada("data_final deve ser posterior à data_inicial");
  const avisos: string[] = [];
  let base = ini;
  if (Number(ini.slice(8, 10)) > 28) {
    base = `${somarMeses(ini.slice(0, 7), 1)}-01`;
    avisos.push(`Depósito no dia ${ini.slice(8, 10)}: aniversário passa para ${base}.`);
  }
  const id = ini <= "2012-05-03" ? "poupanca_antiga" : "poupanca_nova";
  const dia = base.slice(8, 10);
  let acc = UM;
  const memoria: LinhaMemoria[] = [];
  for (let k = 0; ; k++) {
    const inicio = `${somarMeses(base.slice(0, 7), k)}-${dia}`;
    const proximo = `${somarMeses(base.slice(0, 7), k + 1)}-${dia}`;
    if (proximo > fim) break;
    const p = series.periodo(id, inicio);
    const f = fatorDeTaxa(p.valor);
    acc = acc.mul(f);
    memoria.push({ periodo: `${inicio} a ${proximo}`, taxa: p.valor.toString(), fator: f.toDecimalPlaces(10).toString(), fatorAcumulado: acc.toDecimalPlaces(10).toString() });
  }
  if (memoria.length === 0) avisos.push("Nenhum aniversário completo no período: sem rendimento.");
  return { fator: acc.toString(), memoria, avisos };
}
