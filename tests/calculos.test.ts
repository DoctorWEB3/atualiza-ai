import { describe, expect, it } from "vitest";
import { seriesTeste } from "./fixtures";
import { atualizar } from "../lib/calc/atualizar";
import { taxaLegalDeFatores } from "../lib/calc/taxaLegal";
import { multaMoraTributaria } from "../lib/calc/selic";
import { diasUteis, feriadosNacionais } from "../lib/datas";

const s = seriesTeste();

describe("índices de preço (R$ 1.000, jan a mar/2026)", () => {
  const base = { regime: "indice", valor: 1000, data_inicial: "2026-01-01", data_final: "2026-03-31" } as const;
  it("IPCA com mês inicial e final", () => expect(atualizar(s, { ...base, indice: "ipca" }).valor_corrigido).toBe("1019.21"));
  it("IPCA sem o mês inicial", () => expect(atualizar(s, { ...base, indice: "ipca", convencao: "vencimento" }).valor_corrigido).toBe("1015.86"));
  it("IGP-M com mês inicial e final", () => expect(atualizar(s, { ...base, indice: "igpm" }).valor_corrigido).toBe("1001.95"));
  it("IGP-M sem o mês inicial (deflação)", () => expect(atualizar(s, { ...base, indice: "igpm", convencao: "vencimento" }).valor_corrigido).toBe("997.86"));
  it("piso nominal segura a deflação", () => {
    const r = atualizar(s, { ...base, indice: "igpm", convencao: "vencimento", piso_nominal: true });
    expect(r.valor_corrigido).toBe("1000.00");
    expect(r.avisos.length).toBe(1);
  });
});

describe("TR (Calculadora do Cidadão)", () => {
  it("01/01/2026 a 01/03/2026 = R$ 1.002,93", () =>
    expect(atualizar(s, { regime: "tr", valor: 1000, data_inicial: "2026-01-01", data_final: "2026-03-01" }).valor_corrigido).toBe("1002.93"));
  it("01/01/2026 a 15/02/2026 = R$ 1.002,47 (fração pro rata dias úteis)", () =>
    expect(atualizar(s, { regime: "tr", valor: 1000, data_inicial: "2026-01-01", data_final: "2026-02-15" }).valor_corrigido).toBe("1002.47"));
});

describe("poupança", () => {
  it("R$ 15.632,54 de 28/06/2014 a 28/07/2018 = R$ 20.737,55", () =>
    expect(atualizar(s, { regime: "poupanca", valor: "15632.54", data_inicial: "2014-06-28", data_final: "2018-07-28" }).valor_corrigido).toBe("20737.55"));
});

describe("Taxa Legal", () => {
  it("recalcula a TL de 09/2025 (Selic 08/2025 ÷ IPCA-15 08/2025)", () =>
    expect(taxaLegalDeFatores("1.01164156", "-0.14").toString()).toBe("1.305984"));
  it("variante com dedução do INPC (Manual CJF: 1,377047)", () =>
    expect(taxaLegalDeFatores("1.01164156", "-0.21").toNumber()).toBeCloseTo(1.377047, 5));
  it("nunca negativa", () => expect(taxaLegalDeFatores("1.005", "1.2").toString()).toBe("0"));
  it("civil: IPCA + TL computada no mês seguinte", () => {
    const r = atualizar(s, { regime: "civil_lei_14905", valor: 1000, data_inicial: "2026-01-10", data_final: "2026-03-10" });
    // juros: meses 02 e 03/2026 usam TL de 01 e 02/2026
    expect(r.juros_percentual).toBe("1.929742");
    expect(r.memoria.juros.map((l) => l.observacao)).toEqual(["Taxa Legal da competência 2026-01", "Taxa Legal da competência 2026-02"]);
  });
});

describe("Selic tributária e multa", () => {
  it("multa limitada a 20%", () => {
    expect(multaMoraTributaria(10).toString()).toBe("3.3");
    expect(multaMoraTributaria(100).toString()).toBe("20");
  });
  it("vencimento em 07/2025, pagamento em 09/2025: Selic de 08 + 1%", () => {
    const r = atualizar(s, { regime: "selic_tributaria", valor: 1000, data_vencimento: "2025-07-20", data_pagamento: "2025-09-10", incluir_multa: false });
    expect(r.juros_percentual).toBe("2.16");
    expect(r.valor_total).toBe("1021.60");
  });
});

describe("calendário", () => {
  it("Carnaval 2026 em 16 e 17/02", () => {
    const f = feriadosNacionais(2026);
    expect(f.has("2026-02-16") && f.has("2026-02-17")).toBe(true);
  });
  it("janeiro/2026 tem 21 dias úteis", () => expect(diasUteis("2026-01-01", "2026-02-01")).toBe(21));
});

describe("entradas inválidas", () => {
  it("rejeita data mal formatada", () => expect(() => atualizar(s, { regime: "tr", valor: 1, data_inicial: "01/01/2026", data_final: "2026-02-01" })).toThrow());
  it("rejeita valor negativo", () => expect(() => atualizar(s, { regime: "tr", valor: -1, data_inicial: "2026-01-01", data_final: "2026-02-01" })).toThrow());
});
