import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { serie } from "../lib/series/config";
import { baixar, blocos, ingerirSerie, juntar } from "../lib/series/ingestao";
import type { ArquivoSerie, Ponto } from "../lib/series/store";

const resposta = (status: number, corpo: unknown = "", headers: Record<string, string> = {}) =>
  new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), { status, headers });

const buscar = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", buscar);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  buscar.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Avança os timers até a promessa terminar e devolve o resultado ou o erro. */
async function concluir<T>(p: Promise<T>): Promise<T | Error> {
  const r = p.catch((e: Error) => e);
  await vi.runAllTimersAsync();
  return r;
}

describe("juntar", () => {
  const antigos: Ponto[] = [{ data: "2026-01-02", valor: "1" }, { data: "2026-01-05", valor: "2" }];
  it("substitui o valor revisado, não duplica e mantém a ordem", () => {
    const novos: Ponto[] = [{ data: "2026-01-06", valor: "3" }, { data: "2026-01-05", valor: "2.5" }];
    expect(juntar(antigos, novos)).toEqual([
      { data: "2026-01-02", valor: "1" },
      { data: "2026-01-05", valor: "2.5" },
      { data: "2026-01-06", valor: "3" },
    ]);
  });
});

describe("blocos", () => {
  it("nunca passa de 5 anos, sem buraco nem sobreposição", () => {
    expect(blocos("2014-06-10", "2026-12-26")).toEqual([
      ["2014-06-10", "2018-12-31"],
      ["2019-01-01", "2023-12-31"],
      ["2024-01-01", "2026-12-26"],
    ]);
  });
});

describe("baixar", () => {
  const pedir = () => baixar(1, "2026-12-01", "2026-12-26");

  it("503 duas vezes e depois 200: sucesso", async () => {
    buscar
      .mockResolvedValueOnce(resposta(503))
      .mockResolvedValueOnce(resposta(503))
      .mockResolvedValueOnce(resposta(200, [{ data: "01/12/2026", valor: "5.70" }]));
    expect(await concluir(pedir())).toEqual([{ data: "2026-12-01", valor: "5.70" }]);
    expect(buscar).toHaveBeenCalledTimes(3);
  });

  it("404: lista vazia, sem nova tentativa", async () => {
    buscar.mockResolvedValue(resposta(404));
    expect(await concluir(pedir())).toEqual([]);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it("erro de rede também repete", async () => {
    buscar.mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(resposta(200, []));
    expect(await concluir(pedir())).toEqual([]);
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("desiste depois de 6 tentativas", async () => {
    buscar.mockImplementation(async () => resposta(503));
    expect(await concluir(pedir())).toMatchObject({ message: expect.stringContaining("HTTP 503 após 6 tentativas") });
    expect(buscar).toHaveBeenCalledTimes(6);
  });

  it("400 e 200 que não é JSON falham sem repetir", async () => {
    buscar.mockResolvedValueOnce(resposta(400)).mockResolvedValueOnce(resposta(200, "<html>manutenção</html>"));
    expect(await concluir(pedir())).toBeInstanceOf(Error);
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(await concluir(pedir())).toBeInstanceOf(Error);
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it("respeita o Retry-After quando é maior que a espera padrão", async () => {
    buscar.mockResolvedValueOnce(resposta(429, "", { "retry-after": "60" })).mockResolvedValueOnce(resposta(200, []));
    const p = pedir();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(buscar).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(buscar).toHaveBeenCalledTimes(2);
    expect(await p).toEqual([]);
  });
});

describe("ingerirSerie", () => {
  const usd = serie("ptax_usd_venda");
  const salvos: Ponto[] = [{ data: "2026-12-10", valor: "5.73" }, { data: "2026-12-11", valor: "5.74" }];
  let raiz: string;
  let dir: string;
  const arquivo = () => path.join(dir, `${usd.id}.json`);
  const ler = () => JSON.parse(fs.readFileSync(arquivo(), "utf8")) as ArquivoSerie;
  const salvar = () => fs.writeFileSync(arquivo(), JSON.stringify({ id: usd.id, codigoSgs: 1, atualizadoEm: "antes", dados: salvos }));

  beforeEach(() => {
    raiz = fs.mkdtempSync(path.join(os.tmpdir(), "ingestao-"));
    dir = path.join(raiz, "series");
    fs.mkdirSync(dir);
  });
  afterEach(() => fs.rmSync(raiz, { recursive: true, force: true }));

  it("incremental: pede só desde a última data menos 10 dias e junta", async () => {
    salvar();
    buscar.mockResolvedValue(resposta(200, [{ data: "11/12/2026", valor: "5.75" }, { data: "14/12/2026", valor: "5.80" }]));
    await concluir(ingerirSerie(usd, { dir, hoje: "2026-12-14" }));
    expect(buscar).toHaveBeenCalledTimes(1);
    expect(String(buscar.mock.calls[0][0])).toContain("dataInicial=01/12/2026&dataFinal=14/12/2026");
    expect(ler().dados.map((p) => p.valor)).toEqual(["5.73", "5.75", "5.80"]);
  });

  it("sem arquivo: baixa o histórico inteiro", async () => {
    buscar.mockImplementation(async (u) => (String(u).includes("dataFinal=14/12/2026") ? resposta(200, [{ data: "14/12/2026", valor: "5.80" }]) : resposta(404)));
    await concluir(ingerirSerie(usd, { dir, hoje: "2026-12-14" }));
    expect(String(buscar.mock.calls[0][0])).toContain("dataInicial=28/11/1984");
    expect(ler().dados).toHaveLength(1);
  });

  it("não grava quando a consulta vem vazia", async () => {
    salvar();
    buscar.mockImplementation(async () => resposta(404));
    await concluir(ingerirSerie(usd, { dir, hoje: "2026-12-14" }));
    expect(ler().atualizadoEm).toBe("antes");
  });

  it("--full com menos pontos que o existente: erro e arquivo intacto", async () => {
    salvar();
    buscar.mockImplementation(async (u) => (String(u).includes("dataFinal=14/12/2026") ? resposta(200, [{ data: "14/12/2026", valor: "5.80" }]) : resposta(404)));
    expect(await concluir(ingerirSerie(usd, { dir, hoje: "2026-12-14", completo: true }))).toBeInstanceOf(Error);
    expect(ler().dados).toEqual(salvos);
  });
});
