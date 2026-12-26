import fs from "node:fs";
import path from "node:path";
import { SITE, URL_INSTRUCOES } from "./site";
import { PRECOS, REDE } from "./x402";

const REDES = {
  testnet: {
    caip2: "stellar:testnet",
    passphrase: "Test SDF Network ; September 2015",
    emissor: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    contrato: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  },
  mainnet: {
    caip2: "stellar:pubnet",
    passphrase: "Public Global Stellar Network ; September 2015",
    emissor: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    contrato: "CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75",
  },
} as const;
const ativa = REDES[REDE];

const VALORES: Record<string, string> = {
  BASE_URL: SITE,
  NETWORK: REDE,
  NETWORK_CAIP2: ativa.caip2,
  NETWORK_PASSPHRASE: ativa.passphrase,
  USDC_ISSUER: ativa.emissor,
  USDC_CONTRACT: ativa.contrato,
  TESTNET_USDC_ISSUER: REDES.testnet.emissor,
  TESTNET_USDC_CONTRACT: REDES.testnet.contrato,
  MAINNET_USDC_ISSUER: REDES.mainnet.emissor,
  PRICE_ATUALIZAR: PRECOS.atualizar,
  PRICE_INDICES: PRECOS.indices,
  PRICE_PTAX: PRECOS.ptax,
};

/** Texto de content/agentes.md com rede, emissor, contrato e preços preenchidos. */
export function instrucoes(): string {
  const md = fs.readFileSync(path.join(process.cwd(), "content", "agentes.md"), "utf8");
  return md.replace(/\{\{(\w+)\}\}/g, (_, nome: string) => {
    const v = VALORES[nome];
    if (v === undefined) throw new Error(`content/agentes.md: placeholder desconhecido ${nome}`);
    return v;
  });
}

/** Resumo em JSON para /api/docs. */
export function onboarding() {
  return {
    instructions: URL_INSTRUCOES,
    network: REDE,
    network_caip2: ativa.caip2,
    network_passphrase: ativa.passphrase,
    usdc_issuer: ativa.emissor,
    usdc_contract: ativa.contrato,
    prices: PRECOS,
    checklist: ["node >= 22.12", "active Stellar account with XLM for the reserve", "USDC trustline", "USDC balance", "x402 client installed"],
  };
}
