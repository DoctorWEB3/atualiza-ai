import { describe, expect, it } from "vitest";
import { cotacaoPtax } from "../lib/calc/ptax";
import { fatorSelicDiaria } from "../lib/calc/selic";
import { fatorSelicMes } from "../lib/calc/taxaLegal";
import { ErroDados } from "../lib/datas";
import { Series, StoreMemoria } from "../lib/series/store";

// 11/12/2026 é sexta-feira; 25/12/2026 (Natal) também.
const s = new Series(
  new StoreMemoria({
    ptax_usd_venda: [
      { data: "2026-12-08", valor: "5.71" },
      { data: "2026-12-10", valor: "5.7344" },
      { data: "2026-12-11", valor: "5.7407" },
    ],
    selic_anual: [
      { data: "2026-12-10", valor: "13.65" },
      { data: "2026-12-11", valor: "13.65" },
    ],
  }),
);
const ptax = (data: string) => cotacaoPtax(s, "USD", "venda", data);

describe("última data", () => {
  it("expõe a data do último ponto", () => expect(s.ultimaData("ptax_usd_venda")).toBe("2026-12-11"));
});

describe("PTAX sem dado velho", () => {
  it("dia com dado: cotação do dia, sem aviso", () => {
    expect(ptax("2026-12-10")).toMatchObject({ dataCotacao: "2026-12-10", cotacao: "5.7344", aviso: undefined });
  });
  it("sábado usa sexta, com aviso", () => {
    const r = ptax("2026-12-12");
    expect(r).toMatchObject({ dataSolicitada: "2026-12-12", dataCotacao: "2026-12-11", cotacao: "5.7407" });
    expect(r.aviso).toBeTruthy();
  });
  it("dia útil depois do último dado: ErroDados (422)", () => {
    expect(() => ptax("2026-12-14")).toThrow(ErroDados);
    expect(() => ptax("2026-12-14")).toThrow("PTAX de 2026-12-14 ainda não disponível; último dado: 2026-12-11");
    expect(new ErroDados("").status).toBe(422);
  });
  it("feriado cujo dia útil anterior ainda não tem dado: ErroDados", () => {
    expect(() => ptax("2026-12-25")).toThrow("PTAX de 2026-12-25 (usa a cotação de 2026-12-24) ainda não disponível");
  });
  it("dia útil sem dado no meio da série: ErroDados", () => {
    expect(() => ptax("2026-12-09")).toThrow("não consta na série");
  });
});

describe("Selic diária sem dias faltando", () => {
  it("período além do último dado: ErroDados", () => {
    expect(() => fatorSelicDiaria(s, "2026-12-10", "2026-12-15")).toThrow(ErroDados);
    expect(() => fatorSelicDiaria(s, "2026-12-14", "2026-12-15")).toThrow(ErroDados);
  });
  it("data final é exclusiva: até segunda só exige a sexta", () => {
    expect(fatorSelicDiaria(s, "2026-12-10", "2026-12-14").memoria[0].observacao).toBe("2 dias úteis");
  });
  it("Taxa Legal recalculada também exige o mês completo", () => {
    expect(() => fatorSelicMes(s, "2026-12")).toThrow(ErroDados);
  });
});
