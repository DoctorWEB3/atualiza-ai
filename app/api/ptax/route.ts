import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { cotacaoPtax, converter } from "@/lib/calc/ptax";
import { erro, seriesProducao } from "@/lib/http";
import { validarData } from "@/lib/datas";
import { pago, PRECOS } from "@/lib/x402";

export const runtime = "nodejs";

const params = z.object({
  moeda: z.enum(["USD", "EUR"]).default("USD"),
  tipo: z.enum(["compra", "venda"]).default("venda"),
  data: z.string().transform(validarData),
  valor: z.string().optional(),
  sentido: z.enum(["para_reais", "de_reais"]).default("para_reais"),
});

async function handler(req: NextRequest) {
  try {
    const p = params.parse(Object.fromEntries(req.nextUrl.searchParams));
    const c = cotacaoPtax(seriesProducao(), p.moeda, p.tipo, p.data);
    const conversao = p.valor ? { valor: p.valor, sentido: p.sentido, resultado: converter(p.valor, c.cotacao, p.sentido).toFixed(2) } : undefined;
    return NextResponse.json({ ...c, conversao });
  } catch (e) {
    return erro(e);
  }
}

export const GET = pago(handler, PRECOS.ptax, "Cotação PTAX (dólar e euro, compra e venda) com conversão");
