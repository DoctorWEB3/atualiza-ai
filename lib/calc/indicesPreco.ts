import { Decimal, UM, fatorDeTaxa } from "../decimal";
import { ErroEntrada, mesesEntre, somarMeses, type Mes } from "../datas";
import type { IndicePreco } from "../series/config";
import type { Series } from "../series/store";
import type { LinhaMemoria, ResultadoFator } from "./tipos";

export interface OpcoesIndice {
  /** cidadao: mês inicial e final incluídos; vencimento: exclui o mês inicial. */
  convencao?: "cidadao" | "vencimento";
  /** Usa o índice de N meses antes de cada mês (contratos com defasagem). */
  defasagemMeses?: number;
  /** Deflação entra, mas o fator final não fica abaixo de 1 (Tema 678 do STJ). */
  pisoNominal?: boolean;
}

/**
 * Fator acumulado de um índice de preço mensal: produto de (1 + v/100).
 * Equivale a NI(fim) / NI(ini - 1).
 */
export function fatorIndicePreco(
  series: Series,
  indice: IndicePreco,
  mesIni: Mes,
  mesFim: Mes,
  op: OpcoesIndice = {},
): ResultadoFator {
  const convencao = op.convencao ?? "cidadao";
  const defasagem = op.defasagemMeses ?? 0;
  if (![0, 1, 2].includes(defasagem)) throw new ErroEntrada("defasagem_meses deve ser 0, 1 ou 2");
  const primeiro = convencao === "vencimento" ? somarMeses(mesIni, 1) : mesIni;
  if (primeiro > mesFim) {
    return { fator: "1", memoria: [], avisos: ["Período sem meses a corrigir."] };
  }

  let acc = UM;
  const memoria: LinhaMemoria[] = [];
  for (const mes of mesesEntre(primeiro, mesFim)) {
    const mesIndice = somarMeses(mes, -defasagem);
    const v = series.mensal(indice, mesIndice);
    const f = fatorDeTaxa(v);
    acc = acc.mul(f);
    memoria.push({
      periodo: mes,
      taxa: v.toString(),
      fator: f.toDecimalPlaces(10).toString(),
      fatorAcumulado: acc.toDecimalPlaces(10).toString(),
      ...(defasagem ? { observacao: `índice de ${mesIndice}` } : {}),
    });
  }

  const avisos: string[] = [];
  if (op.pisoNominal && acc.lt(UM)) {
    avisos.push("Deflação acumulada: valor mantido no nominal (piso_nominal).");
    acc = new Decimal(1);
  }
  return { fator: acc.toString(), memoria, avisos };
}
