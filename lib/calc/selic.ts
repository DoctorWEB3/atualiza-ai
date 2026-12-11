import { Decimal, UM, arredondar, fatorDeTaxa, truncar } from "../decimal";
import { ErroEntrada, mesDe, mesesEntre, somarMeses, type DataISO, type Mes } from "../datas";
import type { Series } from "../series/store";
import type { LinhaMemoria, ResultadoFator } from "./tipos";

/**
 * Selic capitalizada por dia útil (critério de mercado / Calculadora do Cidadão):
 * TSelic = (1 + S/100)^(1/252) − 1, arredondada em 8 casas;
 * fator diário e produto parcial truncados em 16 casas; fator final arredondado em 8.
 * Data inicial inclusive, data final exclusive.
 */
export function fatorSelicDiaria(series: Series, ini: DataISO, fim: DataISO): ResultadoFator {
  if (fim <= ini) throw new ErroEntrada("data_final deve ser posterior à data_inicial");
  let acc = UM;
  let dias = 0;
  const umSobre252 = new Decimal(1).div(252);
  for (const { valor } of series.diarios("selic_anual", ini, fim)) {
    const t = arredondar(fatorDeTaxa(valor).pow(umSobre252).minus(UM), 8);
    acc = truncar(acc.mul(truncar(UM.plus(t), 16)), 16);
    dias++;
  }
  const fator = arredondar(acc, 8);
  return {
    fator: fator.toString(),
    memoria: [{ periodo: `${ini} a ${fim}`, taxa: fator.minus(1).mul(100).toString(), fator: fator.toString(), fatorAcumulado: fator.toString(), observacao: `${dias} dias úteis` }],
    avisos: dias === 0 ? ["Nenhum dia útil com Selic no período."] : [],
  };
}

/** Soma simples das Selic mensais (SGS 4390) nos meses informados. */
export function somaSelicMensal(series: Series, meses: Mes[]): { percentual: Decimal; memoria: LinhaMemoria[] } {
  let soma = new Decimal(0);
  const memoria: LinhaMemoria[] = [];
  for (const m of meses) {
    const v = series.mensal("selic_mensal", m);
    soma = soma.plus(v);
    memoria.push({ periodo: m, taxa: v.toString(), fator: "", fatorAcumulado: soma.toString() });
  }
  return { percentual: soma, memoria };
}

/**
 * Juros de mora sobre tributos federais (art. 61, §3º, Lei 9.430/96):
 * soma da Selic mensal do mês seguinte ao vencimento até o mês anterior ao pagamento,
 * mais 1% no mês do pagamento.
 */
export function jurosSelicTributaria(series: Series, vencimento: DataISO, pagamento: DataISO) {
  const mv = mesDe(vencimento);
  const mp = mesDe(pagamento);
  if (mp <= mv) return { percentual: new Decimal(0), memoria: [] as LinhaMemoria[] };
  const meses = mp > somarMeses(mv, 1) ? mesesEntre(somarMeses(mv, 1), somarMeses(mp, -1)) : [];
  const r = somaSelicMensal(series, meses);
  r.percentual = r.percentual.plus(1);
  r.memoria.push({ periodo: mp, taxa: "1", fator: "", fatorAcumulado: r.percentual.toString(), observacao: "1% no mês do pagamento" });
  return r;
}

/** Multa de mora tributária: 0,33% por dia de atraso, limitada a 20% (art. 61 da Lei 9.430/96). */
export function multaMoraTributaria(diasAtraso: number): Decimal {
  if (diasAtraso <= 0) return new Decimal(0);
  return Decimal.min(new Decimal("0.33").mul(diasAtraso), 20);
}

export { fatorDeTaxa };
