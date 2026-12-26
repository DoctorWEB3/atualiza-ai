import { z } from "zod";
import { Decimal, UM, CEM, reais } from "../decimal";
import { diasCorridos, mesDe, mesesEntre, somarMeses, validarData, ErroEntrada } from "../datas";
import { INDICES_PRECO } from "../series/config";
import type { Series } from "../series/store";
import { fatorIndicePreco } from "./indicesPreco";
import { jurosTaxaLegal } from "./taxaLegal";
import { fatorSelicDiaria, jurosSelicTributaria, multaMoraTributaria, somaSelicMensal } from "./selic";
import { fatorTR } from "./tr";
import { fatorPoupanca } from "./poupanca";
import type { LinhaMemoria } from "./tipos";

const data = z.string().transform((s) => validarData(s));
const valor = z.union([z.string(), z.number()]).transform((v, ctx) => {
  try {
    const d = new Decimal(v);
    if (d.isNaN() || d.lte(0)) throw new Error();
    return d;
  } catch {
    ctx.addIssue({ code: "custom", message: "valor deve ser número positivo" });
    return z.NEVER;
  }
});

const jurosSchema = z
  .discriminatedUnion("tipo", [
    z.object({ tipo: z.literal("nenhum") }),
    z.object({ tipo: z.literal("simples"), taxa_mensal: z.number().min(0).max(100), desde: data.optional() }),
    z.object({ tipo: z.literal("compostos"), taxa_mensal: z.number().min(0).max(100), desde: data.optional() }),
    z.object({ tipo: z.literal("taxa_legal"), deducao: z.enum(["IPCA-15", "INPC"]).optional(), desde: data.optional() }),
  ])
  .default({ tipo: "nenhum" });

export const entradaAtualizar = z.discriminatedUnion("regime", [
  z.object({
    regime: z.literal("indice"),
    indice: z.enum(INDICES_PRECO),
    valor,
    data_inicial: data,
    data_final: data,
    convencao: z.enum(["cidadao", "vencimento"]).optional(),
    defasagem_meses: z.number().int().min(0).max(2).optional(),
    piso_nominal: z.boolean().optional(),
    juros: jurosSchema,
    multa_percentual: z.number().min(0).max(100).optional(),
  }),
  z.object({
    regime: z.literal("civil_lei_14905"),
    valor,
    data_inicial: data,
    data_final: data,
    indice_correcao: z.enum(["ipca", "ipca15"]).default("ipca"),
    juros_desde: data.optional(),
    multa_percentual: z.number().min(0).max(100).optional(),
  }),
  z.object({ regime: z.literal("selic_diaria"), valor, data_inicial: data, data_final: data }),
  z.object({ regime: z.literal("selic_tributaria"), valor, data_vencimento: data, data_pagamento: data, incluir_multa: z.boolean().default(true) }),
  z.object({ regime: z.literal("selic_simples"), valor, data_inicial: data, data_final: data }),
  z.object({ regime: z.literal("fazenda_publica"), valor, competencia: z.string().regex(/^\d{4}-\d{2}$/), data_conta: data }),
  z.object({ regime: z.literal("tr"), valor, data_inicial: data, data_final: data, ancora: z.enum(["final", "inicial"]).default("final") }),
  z.object({ regime: z.literal("poupanca"), valor, data_inicial: data, data_final: data }),
]);

export type EntradaAtualizar = z.input<typeof entradaAtualizar>;

export interface Resultado {
  regime: string;
  valor_original: string;
  fator_correcao: string;
  valor_corrigido: string;
  juros_percentual: string;
  juros_valor: string;
  multa_valor: string;
  valor_total: string;
  memoria: { correcao: LinhaMemoria[]; juros: LinhaMemoria[] };
  avisos: string[];
  metodologia: string;
}

function montar(
  regime: string,
  v: Decimal,
  fator: Decimal,
  jurosPct: Decimal,
  multaPct: Decimal,
  memC: LinhaMemoria[],
  memJ: LinhaMemoria[],
  avisos: string[],
  metodologia: string,
): Resultado {
  const corrigido = v.mul(fator);
  const juros = corrigido.mul(jurosPct).div(CEM);
  const multa = corrigido.mul(multaPct).div(CEM);
  return {
    regime,
    valor_original: v.toFixed(2),
    fator_correcao: fator.toDecimalPlaces(10).toString(),
    valor_corrigido: reais(corrigido).toFixed(2),
    juros_percentual: jurosPct.toDecimalPlaces(6).toString(),
    juros_valor: reais(juros).toFixed(2),
    multa_valor: reais(multa).toFixed(2),
    valor_total: reais(corrigido.plus(juros).plus(multa)).toFixed(2),
    memoria: { correcao: memC, juros: memJ },
    avisos,
    metodologia,
  };
}

function checarOrdem(a: string, b: string) {
  if (b < a) throw new ErroEntrada("A data final não pode ser anterior à inicial.");
}

/** Meses de juros entre duas datas: meses cheios + fração em dias corridos/30. */
function mesesProRata(ini: string, fim: string): Decimal {
  let meses = 0;
  let d = ini;
  for (;;) {
    const prox = `${somarMeses(d.slice(0, 7), 1)}-${d.slice(8, 10)}`;
    if (prox > fim || isNaN(Date.parse(prox))) break;
    d = prox;
    meses++;
  }
  return new Decimal(meses).plus(new Decimal(diasCorridos(d, fim)).div(30));
}

export function atualizar(series: Series, bruto: unknown): Resultado {
  const e = entradaAtualizar.parse(bruto);
  switch (e.regime) {
    case "indice": {
      checarOrdem(e.data_inicial, e.data_final);
      const r = fatorIndicePreco(series, e.indice, mesDe(e.data_inicial), mesDe(e.data_final), {
        convencao: e.convencao,
        defasagemMeses: e.defasagem_meses,
        pisoNominal: e.piso_nominal,
      });
      let jurosPct = new Decimal(0);
      let memJ: LinhaMemoria[] = [];
      const j = e.juros;
      if (j.tipo === "simples" || j.tipo === "compostos") {
        const n = mesesProRata(j.desde ?? e.data_inicial, e.data_final);
        jurosPct =
          j.tipo === "simples"
            ? new Decimal(j.taxa_mensal).mul(n)
            : UM.plus(new Decimal(j.taxa_mensal).div(CEM)).pow(n).minus(UM).mul(CEM);
        memJ = [{ periodo: `${j.desde ?? e.data_inicial} a ${e.data_final}`, taxa: String(j.taxa_mensal), fator: "", fatorAcumulado: jurosPct.toString(), observacao: `${n.toDecimalPlaces(4)} meses (pro rata dias/30)` }];
      } else if (j.tipo === "taxa_legal") {
        const t = jurosTaxaLegal(series, mesDe(j.desde ?? e.data_inicial), mesDe(e.data_final), { deducao: j.deducao });
        jurosPct = new Decimal(t.percentual);
        memJ = t.memoria;
      }
      return montar("indice", e.valor, new Decimal(r.fator), jurosPct, new Decimal(e.multa_percentual ?? 0), r.memoria, memJ, r.avisos,
        "Fator = produto de (1 + variação/100) dos meses do período; juros sobre o valor corrigido.");
    }
    case "civil_lei_14905": {
      checarOrdem(e.data_inicial, e.data_final);
      if (e.data_inicial < "2024-08-30") throw new ErroEntrada("Regime da Lei 14.905/2024 vale a partir de 30/08/2024. Para períodos anteriores, use o regime 'indice'.");
      const r = fatorIndicePreco(series, e.indice_correcao, mesDe(e.data_inicial), mesDe(e.data_final));
      const t = jurosTaxaLegal(series, mesDe(e.juros_desde ?? e.data_inicial), mesDe(e.data_final));
      return montar("civil_lei_14905", e.valor, new Decimal(r.fator), new Decimal(t.percentual), new Decimal(e.multa_percentual ?? 0), r.memoria, t.memoria, r.avisos,
        "Correção pelo IPCA (art. 389, parágrafo único, do CC) e juros pela Taxa Legal (art. 406 do CC; Res. CMN 5.171/2024), juros simples sobre o valor corrigido, TL de cada competência computada no mês seguinte (Manual de Cálculos do CJF).");
    }
    case "selic_diaria": {
      checarOrdem(e.data_inicial, e.data_final);
      const r = fatorSelicDiaria(series, e.data_inicial, e.data_final);
      return montar("selic_diaria", e.valor, new Decimal(r.fator), new Decimal(0), new Decimal(0), r.memoria, [], r.avisos,
        "Selic capitalizada por dia útil, base 252; data inicial inclusive e final exclusive.");
    }
    case "selic_tributaria": {
      checarOrdem(e.data_vencimento, e.data_pagamento);
      const j = jurosSelicTributaria(series, e.data_vencimento, e.data_pagamento);
      const multa = e.incluir_multa ? multaMoraTributaria(diasCorridos(e.data_vencimento, e.data_pagamento)) : new Decimal(0);
      return montar("selic_tributaria", e.valor, UM, j.percentual, multa, [], j.memoria, j.avisos,
        "Juros: Selic mensal do mês seguinte ao vencimento até o anterior ao pagamento + 1% no mês do pagamento; multa de 0,33% ao dia, limitada a 20% (Lei 9.430/96, art. 61).");
    }
    case "selic_simples": {
      checarOrdem(e.data_inicial, e.data_final);
      const meses = mesesEntre(somarMeses(mesDe(e.data_inicial), 1), mesDe(e.data_final));
      const s = somaSelicMensal(series, meses);
      return montar("selic_simples", e.valor, UM.plus(s.percentual.div(CEM)), new Decimal(0), new Decimal(0), s.memoria, [], s.avisos,
        "Soma simples da Selic mensal do mês seguinte ao inicial até o mês final, inclusive (critério judicial: correção e juros numa só taxa).");
    }
    case "fazenda_publica": {
      const comp = e.competencia;
      const mesConta = mesDe(e.data_conta);
      if (comp < "2021-12") throw new ErroEntrada("Competências anteriores a 12/2021 seguem regime anterior à EC 113/2021, ainda não suportado.");
      if (mesConta <= comp) throw new ErroEntrada("A data da conta deve ser posterior à competência.");
      const avisos: string[] = [];
      // Fase 1: Selic simples do mês seguinte à competência até ago/2025.
      const fimSelic = mesConta < "2025-09" ? mesConta : "2025-08";
      const iniSelic = somarMeses(comp, 1);
      const s = iniSelic <= fimSelic ? somaSelicMensal(series, mesesEntre(iniSelic, fimSelic)) : { percentual: new Decimal(0), memoria: [], avisos: [] };
      avisos.push(...s.avisos);
      let fator = UM.plus(s.percentual.div(CEM));
      let memC = s.memoria;
      let jurosPct = new Decimal(0);
      let memJ: LinhaMemoria[] = [];
      // Fase 2: a partir de set/2025, IPCA-15 + Taxa Legal sobre o valor corrigido.
      const ini2 = comp >= "2025-09" ? somarMeses(comp, 1) : "2025-09";
      if (mesConta >= ini2) {
        const r = fatorIndicePreco(series, "ipca15", ini2, mesConta);
        fator = fator.mul(new Decimal(r.fator));
        memC = memC.concat(r.memoria);
        const t = jurosTaxaLegal(series, somarMeses(ini2, -1), mesConta);
        jurosPct = new Decimal(t.percentual);
        memJ = t.memoria;
        avisos.push("A partir de 09/2025: IPCA-15 + Taxa Legal. Confira o enquadramento do crédito no Manual de Cálculos do CJF antes de usar em juízo.");
      }
      return montar("fazenda_publica", e.valor, fator, jurosPct, new Decimal(0), memC, memJ, avisos,
        "EC 113/2021: Selic simples de 12/2021 a 08/2025, do mês seguinte à competência; depois, IPCA-15 + Taxa Legal (Manual de Cálculos do CJF, 2026).");
    }
    case "tr": {
      checarOrdem(e.data_inicial, e.data_final);
      const r = fatorTR(series, e.data_inicial, e.data_final, e.ancora);
      return montar("tr", e.valor, new Decimal(r.fator), new Decimal(0), new Decimal(0), r.memoria, [], r.avisos,
        e.ancora === "final"
          ? "TR por períodos mensais contados a partir da data final; fração inicial pro rata dias úteis (Calculadora do Cidadão)."
          : "TR por períodos mensais contados a partir da data inicial; fração final pro rata dias úteis (critério B3).");
    }
    case "poupanca": {
      checarOrdem(e.data_inicial, e.data_final);
      const r = fatorPoupanca(series, e.data_inicial, e.data_final);
      return montar("poupanca", e.valor, new Decimal(r.fator), new Decimal(0), new Decimal(0), r.memoria, [], r.avisos,
        "Rendimento creditado só no aniversário; produto dos rendimentos mensais (SGS 25 até 03/05/2012; SGS 195 depois).");
    }
  }
}
