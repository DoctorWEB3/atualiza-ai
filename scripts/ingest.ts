/**
 * Atualiza as séries do SGS do Banco Central em data/series/<id>.json.
 * Uso: npm run ingest              (as que podem ter dado novo, conforme a frequência de cada uma)
 *      npm run ingest -- ipca tr   (só algumas)
 *      npm run ingest -- --full    (histórico completo)
 * Rodado em dias úteis pelo GitHub Actions (.github/workflows/ingest.yml).
 * Cada série é gravada assim que termina; sai com código 1 se alguma falhar.
 */
import fs from "node:fs";
import path from "node:path";
import { SERIES } from "../lib/series/config";
import { ErroBcb, ingerirSerie, proximaConsulta, registrarFalha } from "../lib/series/ingestao";

const DIR = path.join(process.cwd(), "data", "series");

async function main() {
  const args = process.argv.slice(2);
  const completo = args.includes("--full");
  const pedidas = args.filter((a) => a !== "--full");
  const desconhecidas = pedidas.filter((p) => !SERIES.some((s) => s.id === p));
  if (desconhecidas.length) throw new Error(`Argumento desconhecido: ${desconhecidas.join(", ")}`);
  const alvo = pedidas.length ? SERIES.filter((s) => pedidas.includes(s.id)) : SERIES;

  fs.mkdirSync(DIR, { recursive: true });
  const hoje = new Date().toISOString().slice(0, 10);
  const resumo: { id: string; ok: boolean; detalhe: string }[] = [];
  for (const s of alvo) {
    try {
      // Série pedida pelo nome ou --full: consulta sempre.
      const proxima = completo || pedidas.length ? "" : proximaConsulta(s, DIR);
      if (proxima > hoje) {
        resumo.push({ id: s.id, ok: true, detalhe: `em dia; próxima consulta a partir de ${proxima}` });
        continue;
      }
      resumo.push({ id: s.id, ok: true, detalhe: await ingerirSerie(s, { dir: DIR, hoje, completo }) });
      registrarFalha(DIR, s.id, undefined);
    } catch (e) {
      if (e instanceof ErroBcb) registrarFalha(DIR, s.id, e.message);
      resumo.push({ id: s.id, ok: false, detalhe: (e as Error).message });
    }
  }

  const falhas = resumo.filter((r) => !r.ok).length;
  console.log(`\nResumo: ${resumo.length - falhas} ok, ${falhas} com falha`);
  for (const r of resumo) console.log(`${r.ok ? "ok    " : "FALHOU"} ${r.id.padEnd(16)} ${r.detalhe}`);
  if (falhas) process.exitCode = 1;
}

main().catch((e) => {
  console.error((e as Error).message);
  process.exitCode = 1;
});
