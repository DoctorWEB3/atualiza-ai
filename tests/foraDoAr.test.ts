import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cotacaoPtax } from "../lib/calc/ptax";
import { fatorSelicDiaria } from "../lib/calc/selic";
import { ErroDados, ErroIndisponivel } from "../lib/datas";
import { erro } from "../lib/http";
import { serie } from "../lib/series/config";
import { proximaConsulta, registrarFalha } from "../lib/series/ingestao";
import { Series, StoreMemoria, lerFalhas } from "../lib/series/store";

const dados = {
  ptax_usd_venda: [{ data: "2026-12-21", valor: "5.65" }],
  selic_anual: [{ data: "2026-12-21", valor: "13.65" }],
  ipca: [{ data: "2026-11-01", valor: "0.36" }],
};
const fora = new Series(new StoreMemoria(dados, {}, { ptax_usd_venda: "2026-12-22T12:17:00Z", selic_anual: "2026-12-22T12:17:00Z" }));
const ptax = (data: string) => cotacaoPtax(fora, "USD", "venda", data);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime("2026-12-23T15:00:00Z");
});
afterEach(() => void vi.useRealTimers());

describe("BCB fora do ar", () => {
  it("dado que falta por causa da falha: 503 com aviso do índice", async () => {
    expect(() => ptax("2026-12-22")).toThrow(ErroIndisponivel);
    expect(() => ptax("2026-12-22")).toThrow(/Dólar PTAX venda: .*fora do ar no momento.*Tente novamente em breve/);
    expect(() => fatorSelicDiaria(fora, "2026-12-21", "2026-12-23")).toThrow(ErroIndisponivel);
    const r = erro(new ErroIndisponivel("fora"));
    expect(r.status).toBe(503);
    expect(r.headers.get("retry-after")).toBe("3600");
    expect(await r.json()).toEqual({ erro: "fora" });
  });
  it("dado já salvo: responde normalmente", () => expect(ptax("2026-12-21").cotacao).toBe("5.65"));
  it("data futura ou índice sem falha: continua ErroDados", () => {
    expect(() => ptax("2026-12-28")).toThrow(ErroDados);
    expect(() => fora.mensal("ipca", "2026-12")).toThrow(ErroDados);
  });
});

describe("ingestão", () => {
  let dir: string;
  beforeEach(() => void (dir = fs.mkdtempSync(path.join(os.tmpdir(), "falhas-"))));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  const salvar = (id: string, data: string) => fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ dados: [{ data, valor: "1" }] }));

  it("cada série tem a sua frequência", () => {
    salvar("ipca", "2026-11-01");
    salvar("selic_mensal", "2026-12-01");
    expect(proximaConsulta(serie("ipca"), dir)).toBe("2026-12-30");
    expect(proximaConsulta(serie("selic_mensal"), dir)).toBe(""); // sempre
    expect(proximaConsulta(serie("ipcae"), dir)).toBe(""); // sem arquivo: baixa já
  });
  it("guarda o início da falha e limpa quando volta", () => {
    registrarFalha(dir, "tr", "HTTP 503");
    vi.setSystemTime("2026-12-24T15:00:00Z");
    registrarFalha(dir, "tr", "HTTP 503");
    expect(lerFalhas(dir).tr.desde).toBe("2026-12-23T15:00:00.000Z");
    registrarFalha(dir, "tr", undefined);
    expect(lerFalhas(dir)).toEqual({});
  });
});
