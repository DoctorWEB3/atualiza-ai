import { PRECOS } from "@/lib/x402";

/** "$0.05" -> 0.05 */
function numero(preco: string): number {
  const n = Number(preco.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : NaN;
}

/** "$0.05" -> "US$ 0,05" (mantém as casas decimais configuradas). */
export function formatarPreco(preco: string): string {
  const limpo = preco.replace(/[^0-9.]/g, "");
  return limpo ? `US$ ${limpo.replace(".", ",")}` : preco;
}

export const precos = {
  atualizar: formatarPreco(PRECOS.atualizar),
  indices: formatarPreco(PRECOS.indices),
  ptax: formatarPreco(PRECOS.ptax),
};

/** Menor preço entre as rotas pagas, para "a partir de". */
export const precoMinimo = (() => {
  const lista = Object.values(PRECOS).filter((p) => !Number.isNaN(numero(p)));
  lista.sort((a, b) => numero(a) - numero(b));
  return formatarPreco(lista[0] ?? PRECOS.indices);
})();
