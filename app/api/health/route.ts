import { NextResponse } from "next/server";
import { SERIES, serieLiberada } from "@/lib/series/config";
import { seriesProducao } from "@/lib/http";
import { REDE } from "@/lib/x402";

export const runtime = "nodejs";

export async function GET() {
  const s = seriesProducao();
  const series = SERIES.map((x) => {
    try {
      return { id: x.id, liberada: serieLiberada(x.id), ultimo: s.ultimaData(x.id) ?? null, atualizado_em: s.atualizadoEm(x.id), bcb_fora_do_ar_desde: s.falhaDesde(x.id) ?? null };
    } catch {
      return { id: x.id, liberada: serieLiberada(x.id), ultimo: null, atualizado_em: null, bcb_fora_do_ar_desde: s.falhaDesde(x.id) ?? null };
    }
  });
  return NextResponse.json({ status: "ok", rede: REDE, series });
}
