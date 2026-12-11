import type { NextConfig } from "next";

const config: NextConfig = {
  // As séries ficam em data/series e são lidas em tempo de execução pelas rotas.
  outputFileTracingIncludes: { "/api/**": ["./data/series/**"] },
};

export default config;
