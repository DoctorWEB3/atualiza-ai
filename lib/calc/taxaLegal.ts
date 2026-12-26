import { Decimal, CEM, UM, arredondar, fatorDeTaxa } from "../decimal";
import { mesesEntre, somarMeses, type Mes } from "../datas";
import type { Series } from "../series/store";
import type { LinhaMemoria } from "./tipos";

/**
 * Taxa Legal pela fórmula da Res. CMN 5.171/2024, a partir dos fatores já apurados.
 * fatorSelic: produto das Selic diárias do mês anterior (8 casas).
 * variacaoDeducao: IPCA-15 do mês anterior (ou INPC, na variante previdenciária).
 */
export function taxaLegalDeFatores(fatorSelic: Decimal.Value, variacaoDeducaoPct: Decimal.Value): Decimal {
  const fs = arredondar(new Decimal(fatorSelic), 8);
  const fi = arredondar(fatorDeTaxa(variacaoDeducaoPct), 4);
  const tl = fs.div(fi).minus(UM).mul(CEM);
  return tl.lt(0) ? new Decimal(0) : arredondar(tl, 6);
}

/** Fator Selic do mês: produto de (1 + Selic_anual/100)^(1/252), 8 casas. */
export function fatorSelicMes(series: Series, mes: Mes): Decimal {
  const ini = `${mes}-01`;
  const fim = `${somarMeses(mes, 1)}-01`;
  series.exigirDiasUteis("selic_anual", ini, fim);
  let f = UM;
  for (const { valor } of series.diarios("selic_anual", ini, fim)) {
    f = f.mul(arredondar(fatorDeTaxa(valor).pow(new Decimal(1).div(252)), 8));
  }
  return arredondar(f, 8);
}

export interface OpcoesJurosTaxaLegal {
  /** Taxa publicada (IPCA-15) ou recalculada com dedução do INPC (benefícios previdenciários). */
  deducao?: "IPCA-15" | "INPC";
}

/**
 * Juros simples pela Taxa Legal, no critério do Manual de Cálculos do CJF:
 * exclui o mês de início, inclui o mês da conta, e a TL de cada competência
 * é computada no mês seguinte (a TL de set./2025 entra em out./2025).
 */
export function jurosTaxaLegal(
  series: Series,
  mesInicio: Mes,
  mesConta: Mes,
  op: OpcoesJurosTaxaLegal = {},
): { percentual: string; memoria: LinhaMemoria[] } {
  let soma = new Decimal(0);
  const memoria: LinhaMemoria[] = [];
  const meses = mesInicio < mesConta ? mesesEntre(somarMeses(mesInicio, 1), mesConta) : [];
  for (const mes of meses) {
    const competencia = somarMeses(mes, -1);
    let tl: Decimal;
    if (op.deducao === "INPC") {
      // TL da competência usa dados do mês anterior a ela.
      const mesDados = somarMeses(competencia, -1);
      tl = taxaLegalDeFatores(fatorSelicMes(series, mesDados), series.mensal("inpc", mesDados));
    } else {
      tl = series.mensal("taxa_legal", competencia);
    }
    soma = soma.plus(tl);
    memoria.push({
      periodo: mes,
      taxa: tl.toString(),
      fator: "",
      fatorAcumulado: soma.toString(),
      observacao: `Taxa Legal da competência ${competencia}`,
    });
  }
  return { percentual: soma.toString(), memoria };
}
