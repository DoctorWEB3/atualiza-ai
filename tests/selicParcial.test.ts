import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { atualizar } from "../lib/calc/atualizar";
import { selicMensalParcial } from "../lib/calc/selic";
import { ErroDados } from "../lib/datas";
import { Series, StoreMemoria } from "../lib/series/store";

/** Selic de nov (fechada) e dez/2026, com a diária até `diariaAte`. O último dia útil de dez/2026 é 31/12. */
function series(dez: string, diariaAte: string[], consultaMensal: string, consultaDiaria = consultaMensal) {
  return new Series(
    new StoreMemoria(
      {
        selic_mensal: [{ data: "2026-11-01", valor: "0.97" }, { data: "2026-12-01", valor: dez }],
        selic_anual: diariaAte.map((data) => ({ data, valor: "13.65" })),
      },
      { selic_mensal: consultaMensal, selic_anual: consultaDiaria },
    ),
  );
}
const parcial = () => series("0.92", ["2026-12-23", "2026-12-24"], "2026-12-26T20:17:00Z");
const fechada = () => series("1.12", ["2026-12-30", "2026-12-31"], "2027-01-04T12:17:00Z");

const simples = (s: Series, data_final: string) => atualizar(s, { regime: "selic_simples", valor: 1000, data_inicial: "2026-10-10", data_final });
const tributaria = (s: Series) =>
  atualizar(s, { regime: "selic_tributaria", valor: 1000, data_vencimento: "2026-11-20", data_pagamento: "2027-01-08", incluir_multa: false });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("Selic mensal parcial", () => {
  it("mês corrente: calcula com o valor mais recente e avisa", () => {
    vi.setSystemTime("2026-12-26T21:00:00Z");
    const r = simples(parcial(), "2026-12-26");
    expect(r.valor_total).toBe("1018.90"); // 0,97 + 0,92
    expect(r.avisos).toEqual([expect.stringContaining("Selic de 12/2026 parcial, com dados até 24/12/2026")]);
    expect(r.memoria.correcao[1].observacao).toContain("parcial");
  });

  it("período só com meses fechados: sem aviso", () => {
    vi.setSystemTime("2026-12-26T21:00:00Z");
    expect(simples(parcial(), "2026-11-30").avisos).toEqual([]);
  });

  it("mês encerrado com valor parcial: ErroDados", () => {
    vi.setSystemTime("2027-01-08T12:00:00Z");
    expect(() => simples(parcial(), "2026-12-31")).toThrow(ErroDados);
    expect(() => tributaria(parcial())).toThrow("Selic de 12/2026: o mês já encerrou");
  });

  it("mês encerrado com valor definitivo: calcula sem aviso", () => {
    vi.setSystemTime("2027-01-08T12:00:00Z");
    const r = tributaria(fechada());
    expect(r.juros_percentual).toBe("2.12"); // 1,12 de dez + 1% do mês do pagamento
    expect(r.avisos).toEqual([]);
  });

  it("consulta no próprio último dia útil ainda não fecha o mês", () => {
    expect(selicMensalParcial(series("1.12", ["2026-12-31"], "2026-12-31T20:17:00Z"))).toMatchObject({ mes: "2026-12" });
  });

  it("mensal desatualizada continua parcial mesmo com a diária completa", () => {
    const s = series("0.71", ["2026-12-18", "2026-12-21", "2026-12-31"], "2026-12-21T20:17:00Z", "2027-01-04T12:17:00Z");
    expect(selicMensalParcial(s)).toEqual({ mes: "2026-12", ate: "2026-12-18" });
  });
});
