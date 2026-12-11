import { NextResponse } from "next/server";
import { SERIES, serieLiberada } from "@/lib/series/config";
import { seriesProducao } from "@/lib/http";
import { REDE } from "@/lib/x402";

export const runtime = "nodejs";

export async function GET() {
  const s = seriesProducao();
  const series = SERIES.map((x) => {
    try {
      return { id: x.id, liberada: serieLiberada(x.id), ultimo: s.ultimo(x.id)?.data ?? null, atualizado_em: s.atualizadoEm(x.id) };
    } catch {
      return { id: x.id, liberada: serieLiberada(x.id), ultimo: null, atualizado_em: null };
    }
  });
  return NextResponse.json({ status: "ok", rede: REDE, series });
}
