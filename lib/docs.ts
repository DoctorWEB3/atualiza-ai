import { onboarding } from "./agentes";
import { INDICES_PRECO, SERIES, serieLiberada } from "./series/config";
import { PRECOS, REDE } from "./x402";

export function documentacao(base: string) {
  return {
    nome: "API de índices e atualização monetária (Brasil)",
    descricao: "Séries oficiais do Banco Central e cálculos de correção monetária, juros e PTAX com memória de cálculo. Pagamento por chamada via x402 (USDC).",
    rede_pagamento: REDE,
    onboarding: onboarding(),
    rotas: [
      {
        metodo: "POST",
        caminho: `${base}/api/atualizar`,
        preco: PRECOS.atualizar,
        corpo: {
          regimes: ["indice", "civil_lei_14905", "selic_diaria", "selic_tributaria", "selic_simples", "fazenda_publica", "tr", "poupanca"],
          exemplo: { regime: "indice", indice: "ipca", valor: 1000, data_inicial: "2026-01-01", data_final: "2026-03-31", juros: { tipo: "simples", taxa_mensal: 1 } },
          indices: INDICES_PRECO.filter((i) => serieLiberada(i)),
        },
      },
      { metodo: "GET", caminho: `${base}/api/indices?serie=ipca&inicio=2025-01-01&fim=2025-12-31`, preco: PRECOS.indices },
      { metodo: "GET", caminho: `${base}/api/ptax?moeda=USD&tipo=venda&data=2026-03-10&valor=100`, preco: PRECOS.ptax },
      { metodo: "GET", caminho: `${base}/api/health`, preco: "gratuito" },
      { metodo: "GET", caminho: `${base}/api/docs`, preco: "gratuito" },
    ],
    series: SERIES.filter((s) => serieLiberada(s.id)).map((s) => ({ id: s.id, nome: s.nome, unidade: s.unidade, fonte: s.fonteOriginal })),
    observacoes: [
      "Datas no formato AAAA-MM-DD. Valores monetários arredondados em 2 casas; fatores com 10 casas.",
      "A cobrança só é liquidada quando a resposta é bem-sucedida (status < 400).",
      "Resultado informativo: confira o critério aplicável ao seu caso (contrato, decisão judicial ou norma).",
    ],
  };
}
