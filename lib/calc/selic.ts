import { Decimal, UM, arredondar, fatorDeTaxa, truncar } from "../decimal";
import { ErroEntrada, dataBrasilia, ehDiaUtil, mesDe, mesesEntre, somarDias, somarMeses, type DataISO, type Mes } from "../datas";
import type { Series } from "../series/store";
import type { LinhaMemoria, ResultadoFator } from "./tipos";

/**
 * Selic capitalizada por dia útil (critério de mercado / Calculadora do Cidadão):
 * TSelic = (1 + S/100)^(1/252) − 1, arredondada em 8 casas;
 * fator diário e produto parcial truncados em 16 casas; fator final arredondado em 8.
 * Data inicial inclusive, data final exclusive.
 * Se faltar dado no fim do período, lança ErroDados em vez de calcular com dias a menos.
 */
export function fatorSelicDiaria(series: Series, ini: DataISO, fim: DataISO): ResultadoFator {
  if (fim <= ini) throw new ErroEntrada("data_final deve ser posterior à data_inicial");
  series.exigirDiasUteis("selic_anual", ini, fim);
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

export interface SelicParcial {
  mes: Mes;
  /** Último dia que o valor parcial com certeza inclui, quando conhecido. */
  ate?: DataISO;
}

/**
 * A Selic mensal (SGS 4390) acumula a cada dia útil e só é definitiva depois do último dia útil do mês.
 * Devolve o último mês da série se o valor salvo ainda for parcial. Os meses anteriores são definitivos:
 * a ingestão os baixa de novo na mesma consulta que traz o mês seguinte.
 */
export function selicMensalParcial(series: Series): SelicParcial | undefined {
  const ultima = series.ultimaData("selic_mensal");
  if (!ultima) return undefined;
  const mes = mesDe(ultima);
  let fechamento = somarDias(`${somarMeses(mes, 1)}-01`, -1);
  while (!ehDiaUtil(fechamento)) fechamento = somarDias(fechamento, -1);

  const consulta = (id: string) => {
    const t = series.atualizadoEm(id);
    return t ? dataBrasilia(new Date(t)) : "";
  };
  const consultaMensal = consulta("selic_mensal");
  // Se a diária foi atualizada depois da mensal, só conta o que já existia na consulta da mensal.
  const limite = consulta("selic_anual") > consultaMensal ? consultaMensal : `${somarMeses(mes, 1)}-01`;
  const ate = series.diarios("selic_anual", `${mes}-01`, limite).at(-1)?.data;
  return ate === fechamento && consultaMensal > fechamento ? undefined : { mes, ate };
}

const mesBr = (m: Mes) => `${m.slice(5, 7)}/${m.slice(0, 4)}`;
const dataBr = (d: DataISO) => `${d.slice(8, 10)}/${mesBr(mesDe(d))}`;

/**
 * Soma simples das Selic mensais (SGS 4390) nos meses informados.
 * Mês corrente: usa o valor parcial e avisa. Mês encerrado só com valor parcial: lança ErroDados.
 */
export function somaSelicMensal(series: Series, meses: Mes[]): { percentual: Decimal; memoria: LinhaMemoria[]; avisos: string[] } {
  let soma = new Decimal(0);
  const memoria: LinhaMemoria[] = [];
  const avisos: string[] = [];
  for (const m of meses) {
    const v = series.mensal("selic_mensal", m);
    let observacao: string | undefined;
    // Só o último mês da série pode ser parcial.
    const parcial = m === mesDe(series.ultimaData("selic_mensal")!) ? selicMensalParcial(series) : undefined;
    if (parcial) {
      observacao = `parcial${parcial.ate ? `, com dados até ${dataBr(parcial.ate)}` : ""}`;
      if (m < mesDe(dataBrasilia(new Date()))) {
        const falhou = series.falhaDesde("selic_mensal") ? "selic_mensal" : "selic_anual";
        throw series.semDado(falhou, somarDias(`${somarMeses(m, 1)}-01`, -1), `Selic de ${mesBr(m)}: o mês já encerrou, mas o valor disponível ainda é ${observacao}. Tente novamente em breve.`);
      }
      avisos.push(`Selic de ${mesBr(m)} ${observacao}: o valor muda a cada dia útil até o fim do mês.`);
    }
    soma = soma.plus(v);
    memoria.push({ periodo: m, taxa: v.toString(), fator: "", fatorAcumulado: soma.toString(), ...(observacao ? { observacao } : {}) });
  }
  return { percentual: soma, memoria, avisos };
}

/**
 * Juros de mora sobre tributos federais (art. 61, §3º, Lei 9.430/96):
 * soma da Selic mensal do mês seguinte ao vencimento até o mês anterior ao pagamento,
 * mais 1% no mês do pagamento.
 */
export function jurosSelicTributaria(series: Series, vencimento: DataISO, pagamento: DataISO) {
  const mv = mesDe(vencimento);
  const mp = mesDe(pagamento);
  if (mp <= mv) return { percentual: new Decimal(0), memoria: [] as LinhaMemoria[], avisos: [] as string[] };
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
