import type { NextConfig } from "next";

const config: NextConfig = {
  // As séries ficam em data/series e são lidas em tempo de execução pelas rotas.
  // content/agentes.md alimenta /llms.txt, /agentes e o campo onboarding de /api/docs.
  outputFileTracingIncludes: {
    "/api/**": ["./data/series/**", "./content/**"],
    "/llms.txt": ["./content/**"],
    "/agentes": ["./content/**"],
  },
};

export default config;
