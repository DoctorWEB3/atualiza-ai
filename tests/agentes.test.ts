import { afterEach, describe, expect, it, vi } from "vitest";

// Só a rede e os preços de lib/x402.ts interessam aqui; o servidor de pagamento não é usado.
vi.mock("@x402/next", () => ({ withX402: vi.fn() }));
vi.mock("@x402/core/server", () => ({ HTTPFacilitatorClient: vi.fn(), x402ResourceServer: vi.fn() }));
vi.mock("@x402/evm/exact/server", () => ({ ExactEvmScheme: vi.fn() }));
vi.mock("@x402/stellar/exact/server", () => ({ ExactStellarScheme: vi.fn() }));
vi.setConfig({ testTimeout: 60_000 });

const EMISSOR = {
  testnet: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  mainnet: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
};
// Iguais a USDC_TESTNET_ADDRESS e USDC_PUBNET_ADDRESS de @x402/stellar.
const CONTRATO = {
  testnet: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  mainnet: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
};
const CAIP2 = { testnet: "stellar:testnet", mainnet: "stellar:pubnet" };

afterEach(() => vi.unstubAllEnvs());

describe.each(["testnet", "mainnet"] as const)("instruções em %s", (rede) => {
  const preparar = () => {
    vi.resetModules();
    vi.stubEnv("X402_REDE", rede);
    vi.stubEnv("URL_PUBLICA", "https://exemplo.test/");
    vi.stubEnv("PRECO_ATUALIZAR", "$0.07");
  };

  it("/llms.txt: 200 em text/plain, com rede, emissor e preço, sem placeholder sobrando", async () => {
    preparar();
    const r = (await import("../app/llms.txt/route")).GET();
    const t = await r.text();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/plain");
    expect(t).toContain(`accepts payments on Stellar ${rede} only (\`${CAIP2[rede]}\`)`);
    expect(t).toContain(`const NETWORK = "${CAIP2[rede]}"`);
    expect(t).toContain(EMISSOR[rede]);
    expect(t).toContain("$0.07");
    expect(t).toContain("https://exemplo.test/api/atualizar");
    expect(t).not.toMatch(/\{\{|\}\}(?!\))/);
  });

  it("/api/docs traz o onboarding da rede ativa", async () => {
    preparar();
    const { documentacao } = await import("../lib/docs");
    expect(documentacao("https://exemplo.test").onboarding).toMatchObject({
      instructions: "https://exemplo.test/llms.txt",
      network: rede,
      usdc_issuer: EMISSOR[rede],
      usdc_contract: CONTRATO[rede],
      prices: { atualizar: "$0.07" },
    });
  });
});
