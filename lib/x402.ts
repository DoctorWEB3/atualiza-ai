import { NextRequest, NextResponse } from "next/server";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { withX402 } from "@x402/next";
import { URL_INSTRUCOES } from "./site";

type Handler = (req: NextRequest) => Promise<NextResponse>;

/** testnet por padrão; mainnet só com X402_REDE=mainnet explícito. */
export const REDE = process.env.X402_REDE === "mainnet" ? "mainnet" : "testnet";
const STELLAR = REDE === "mainnet" ? "stellar:pubnet" : "stellar:testnet";
const BASE = REDE === "mainnet" ? "eip155:8453" : "eip155:84532";

/** Preços em dólar (pagos em USDC). */
export const PRECOS = {
  indices: process.env.PRECO_INDICES ?? "$0.002",
  atualizar: process.env.PRECO_ATUALIZAR ?? "$0.05",
  ptax: process.env.PRECO_PTAX ?? "$0.002",
} as const;

function facilitador(url: string, chave?: string) {
  return new HTTPFacilitatorClient({
    url,
    ...(chave
      ? {
          createAuthHeaders: async () => {
            const h = { Authorization: `Bearer ${chave}` };
            return { verify: h, settle: h, supported: h };
          },
        }
      : {}),
  });
}

let servidor: x402ResourceServer | null = null;
function resourceServer() {
  if (servidor) return servidor;
  const clientes = [facilitador(process.env.FACILITATOR_URL ?? "https://www.x402.org/facilitator", process.env.FACILITATOR_API_KEY)];
  if (process.env.FACILITATOR_STELLAR_URL) {
    clientes.unshift(facilitador(process.env.FACILITATOR_STELLAR_URL, process.env.FACILITATOR_STELLAR_API_KEY));
  }
  servidor = new x402ResourceServer(clientes);
  if (process.env.PAY_TO_STELLAR) servidor.register(STELLAR, new ExactStellarScheme());
  if (process.env.PAY_TO_BASE) servidor.register(BASE, new ExactEvmScheme());
  return servidor;
}

export function formasDePagamento(preco: string) {
  const accepts = [];
  if (process.env.PAY_TO_STELLAR) accepts.push({ scheme: "exact" as const, price: preco, network: STELLAR as `${string}:${string}`, payTo: process.env.PAY_TO_STELLAR });
  if (process.env.PAY_TO_BASE) accepts.push({ scheme: "exact" as const, price: preco, network: BASE as `${string}:${string}`, payTo: process.env.PAY_TO_BASE });
  return accepts;
}

/**
 * Protege a rota com x402. A cobrança só é liquidada se a resposta tiver status < 400,
 * então erro de entrada ou falta de dado não cobra do agente.
 * X402_DESLIGADO=true libera as rotas (só para desenvolvimento local).
 */
export function pago(handler: Handler, preco: string, descricao: string): Handler {
  if (process.env.X402_DESLIGADO === "true") return handler;
  let protegido: Handler | null = null;
  return async (req) => {
    const accepts = formasDePagamento(preco);
    if (accepts.length === 0) {
      return NextResponse.json({ erro: "Pagamento não configurado: defina PAY_TO_STELLAR e/ou PAY_TO_BASE." }, { status: 503 });
    }
    try {
      protegido ??= withX402(handler, { accepts, description: `${descricao}. Setup: ${URL_INSTRUCOES}`, mimeType: "application/json" }, resourceServer());
      return await protegido(req);
    } catch (e) {
      console.error("x402:", e);
      protegido = null;
      servidor = null;
      return NextResponse.json({ erro: "Serviço de pagamento indisponível no momento. Tente de novo em instantes." }, { status: 503 });
    }
  };
}
