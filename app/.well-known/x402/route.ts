import { NextRequest, NextResponse } from "next/server";
import { URL_INSTRUCOES } from "@/lib/site";
import { formasDePagamento, PRECOS } from "@/lib/x402";

// Manifesto para descoberta por agentes: quais recursos são pagos, quanto e onde pagar.
export async function GET(req: NextRequest) {
  const base = req.nextUrl.origin;
  const recurso = (caminho: string, metodo: string, preco: string, descricao: string) => ({
    resource: `${base}${caminho}`,
    method: metodo,
    description: descricao,
    mimeType: "application/json",
    accepts: formasDePagamento(preco),
  });
  return NextResponse.json({
    x402Version: 2,
    resources: [
      recurso("/api/atualizar", "POST", PRECOS.atualizar, "Atualização monetária brasileira com memória de cálculo"),
      recurso("/api/indices", "GET", PRECOS.indices, "Séries oficiais brasileiras por período"),
      recurso("/api/ptax", "GET", PRECOS.ptax, "Cotação PTAX e conversão"),
    ],
    docs: `${base}/api/docs`,
    instructions: URL_INSTRUCOES,
  });
}
