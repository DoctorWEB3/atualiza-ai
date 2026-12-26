/**
 * Endereço público do site. Vem só do ambiente, nunca do cabeçalho Host da requisição:
 * é o endereço que manda agentes para as instruções de pagamento e não pode ser forjado.
 */
export const SITE = (
  process.env.URL_PUBLICA ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/+$/, "");

export const URL_INSTRUCOES = `${SITE}/llms.txt`;
