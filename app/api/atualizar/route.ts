import { NextRequest, NextResponse } from "next/server";
import { atualizar } from "@/lib/calc/atualizar";
import { erro, seriesProducao } from "@/lib/http";
import { pago, PRECOS } from "@/lib/x402";

export const runtime = "nodejs";

async function handler(req: NextRequest) {
  try {
    const corpo = await req.json().catch(() => {
      throw Object.assign(new Error("Envie um JSON no corpo da requisição."), { status: 400 });
    });
    return NextResponse.json(atualizar(seriesProducao(), corpo));
  } catch (e) {
    return erro(e);
  }
}

export const POST = pago(handler, PRECOS.atualizar, "Atualização monetária brasileira (índices de preço, Taxa Legal, Selic, TR, poupança, Fazenda Pública) com memória de cálculo");
