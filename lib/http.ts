import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Series, StoreArquivos } from "./series/store";

let series: Series | null = null;
export function seriesProducao() {
  series ??= new Series(new StoreArquivos());
  return series;
}

export function erro(e: unknown) {
  if (e instanceof ZodError) {
    return NextResponse.json({ erro: "Parâmetros inválidos", detalhes: e.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 });
  }
  const status = (e as { status?: number })?.status;
  if (status && status >= 400 && status < 500) return NextResponse.json({ erro: (e as Error).message }, { status });
  console.error(e);
  return NextResponse.json({ erro: "Erro interno" }, { status: 500 });
}
