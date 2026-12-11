/**
 * Baixa as séries do SGS do Banco Central e grava em data/series/<id>.json.
 * Uso: npm run ingest            (todas)
 *      npm run ingest -- ipca tr (só algumas)
 * Rodado diariamente pelo GitHub Actions (.github/workflows/ingest.yml).
 */
import fs from "node:fs";
import path from "node:path";
import { SERIES, type SerieInfo } from "../lib/series/config";
import type { ArquivoSerie, Ponto } from "../lib/series/store";

const DIR = path.join(process.cwd(), "data", "series");

const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const iso = (b: string) => `${b.slice(6, 10)}-${b.slice(3, 5)}-${b.slice(0, 2)}`;

async function baixar(codigo: number, ini: string, fim: string, tentativas = 4): Promise<{ data: string; dataFim?: string; valor: string }[]> {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json&dataInicial=${br(ini)}&dataFinal=${br(fim)}`;
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(url, { headers: { accept: "application/json" } });
      if (r.status === 404) return [];
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      return Array.isArray(j) ? j : [];
    } catch (e) {
      if (t >= tentativas) throw new Error(`SGS ${codigo} ${ini}..${fim}: ${(e as Error).message}`);
      await new Promise((ok) => setTimeout(ok, 2000 * t));
    }
  }
}

async function ingerir(s: SerieInfo) {
  const hoje = new Date().toISOString().slice(0, 10);
  // O SGS limita consultas de séries diárias a 10 anos: baixa em blocos de 5.
  const pontos: Ponto[] = [];
  let ini = s.inicioHistorico;
  while (ini <= hoje) {
    const fimAno = Math.min(Number(ini.slice(0, 4)) + 4, Number(hoje.slice(0, 4)));
    const fim = fimAno === Number(hoje.slice(0, 4)) ? hoje : `${fimAno}-12-31`;
    for (const p of await baixar(s.codigoSgs, ini, fim)) {
      pontos.push({ data: iso(p.data), valor: String(p.valor), ...(p.dataFim ? { dataFim: iso(p.dataFim) } : {}) });
    }
    ini = `${fimAno + 1}-01-01`;
  }
  // Remove duplicados e ordena.
  const unicos = [...new Map(pontos.map((p) => [p.data, p])).values()].sort((a, b) => a.data.localeCompare(b.data));
  if (unicos.length === 0) throw new Error(`SGS ${s.codigoSgs} (${s.id}) veio vazia`);
  const arq: ArquivoSerie = { id: s.id, codigoSgs: s.codigoSgs, atualizadoEm: new Date().toISOString(), dados: unicos };
  fs.writeFileSync(path.join(DIR, `${s.id}.json`), JSON.stringify(arq));
  console.log(`${s.id.padEnd(16)} ${String(unicos.length).padStart(6)} pontos, último ${unicos[unicos.length - 1].data}`);
}

async function main() {
  fs.mkdirSync(DIR, { recursive: true });
  const pedidas = process.argv.slice(2);
  const alvo = pedidas.length ? SERIES.filter((s) => pedidas.includes(s.id)) : SERIES;
  const falhas: string[] = [];
  for (const s of alvo) {
    try {
      await ingerir(s);
    } catch (e) {
      falhas.push((e as Error).message);
      console.error("FALHA", (e as Error).message);
    }
  }
  if (falhas.length) process.exit(1);
}

main();
