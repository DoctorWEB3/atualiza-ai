import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { selicMensalParcial } from "@/lib/calc/selic";
import { SERIES, serie } from "@/lib/series/config";
import { erro, seriesProducao } from "@/lib/http";
import { validarData } from "@/lib/datas";
import { pago, PRECOS } from "@/lib/x402";

export const runtime = "nodejs";

const params = z.object({
  serie: z.enum(SERIES.map((s) => s.id) as [string, ...string[]]),
  inicio: z.string().transform(validarData),
  fim: z.string().transform(validarData),
});

async function handler(req: NextRequest) {
  try {
    const p = params.parse(Object.fromEntries(req.nextUrl.searchParams));
    if (p.fim < p.inicio) throw Object.assign(new Error("fim anterior ao início"), { status: 400 });
    const s = seriesProducao();
    const info = serie(p.serie);
    const fimExclusivo = new Date(Date.parse(p.fim + "T00:00:00Z") + 86_400_000).toISOString().slice(0, 10);
    const parcial = p.serie === "selic_mensal" ? selicMensalParcial(s) : undefined;
    const dados = s.diarios(p.serie, p.inicio, fimExclusivo).map((d) => ({
      data: d.data,
      valor: d.valor.toString(),
      ...(parcial && d.data === `${parcial.mes}-01` ? { parcial: true, dados_ate: parcial.ate ?? null } : {}),
    }));
    if (dados.length === 0) throw s.semDado(p.serie, p.fim, `${info.nome}: não há dados entre ${p.inicio} e ${p.fim}. Último dado: ${s.ultimaData(p.serie) ?? "nenhum"}.`);
    const incompleta = s.falhaDesde(p.serie) && p.fim > (s.ultimaData(p.serie) ?? "");
    if (dados.length > 5000) throw Object.assign(new Error("Intervalo grande demais (máx. 5.000 pontos)."), { status: 400 });
    return NextResponse.json({
      serie: info.id,
      nome: info.nome,
      unidade: info.unidade,
      fonte: `${info.fonteOriginal}, via Banco Central (SGS ${info.codigoSgs})`,
      atualizado_em: s.atualizadoEm(p.serie),
      ...(incompleta ? { aviso: s.avisoForaDoAr(p.serie) } : {}),
      dados,
    });
  } catch (e) {
    return erro(e);
  }
}

export const GET = pago(handler, PRECOS.indices, "Séries oficiais brasileiras (IPCA, INPC, Selic, TR, Taxa Legal, poupança, PTAX) por período");
