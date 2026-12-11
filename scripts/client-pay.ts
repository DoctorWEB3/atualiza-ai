/**
 * Agente de teste: chama a API pagando via x402 com uma carteira Stellar da TESTNET.
 * Uso:
 *   STELLAR_PRIVATE_KEY=S... API_URL=http://localhost:3000 npm run client:pay
 * Nunca use aqui uma chave de carteira com dinheiro de verdade.
 */
import { x402Client } from "@x402/core/client";
import { decodePaymentResponseHeader } from "@x402/core/http";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";

const REDE = "stellar:testnet";
const chave = process.env.STELLAR_PRIVATE_KEY;
if (!chave) {
  console.error("Defina STELLAR_PRIVATE_KEY (chave secreta S... de uma conta da testnet com USDC de teste).");
  process.exit(1);
}
const base = process.env.API_URL ?? "http://localhost:3000";

const cliente = new x402Client().register(REDE, new ExactStellarScheme(createEd25519Signer(chave, REDE)));
const fetchPago = wrapFetchWithPayment(fetch, cliente);

async function main() {
  const corpo = { regime: "indice", indice: "ipca", valor: 1000, data_inicial: "2026-01-01", data_final: "2026-03-31", juros: { tipo: "simples", taxa_mensal: 1 } };
  const r = await fetchPago(`${base}/api/atualizar`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) });
  console.log("status", r.status);
  console.log(JSON.stringify(await r.json(), null, 2));
  const recibo = r.headers.get("PAYMENT-RESPONSE");
  if (recibo) console.log("pagamento", decodePaymentResponseHeader(recibo));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
