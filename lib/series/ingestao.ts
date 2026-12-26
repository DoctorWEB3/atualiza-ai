// Ingestão das séries do SGS/BCB: download com novas tentativas, junção com o que já existe e gravação.
// Usado só por scripts/ingest.ts; as rotas da API apenas leem os arquivos gravados.
import fs from "node:fs";
import path from "node:path";
import { somarDias, type DataISO } from "../datas";
import type { SerieInfo } from "./config";
import { ARQUIVO_FALHAS, lerFalhas, type ArquivoSerie, type Ponto } from "./store";

/** Espera antes de cada nova tentativa (5 esperas = 6 tentativas). */
const ESPERAS_MS = [5_000, 15_000, 45_000, 120_000, 240_000];
/** Se o BCB pedir mais que isso no Retry-After, desiste da série; a próxima execução recupera. */
const RETRY_AFTER_MAX_MS = 15 * 60_000;
const TIMEOUT_MS = 60_000;
const PAUSA_MS = 300;
/** Dias baixados de novo a cada execução, para pegar revisões. */
const DIAS_REVISAO = 10;

const br = (iso: DataISO) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const iso = (b: string): DataISO => `${b.slice(6, 10)}-${b.slice(3, 5)}-${b.slice(0, 2)}`;
const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/** Retry-After pode vir em segundos ou como data HTTP. */
function lerRetryAfter(v: string | null): number {
  if (!v) return 0;
  const ms = /^\d+$/.test(v.trim()) ? Number(v) * 1000 : Date.parse(v) - Date.now();
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}

/** O BCB não respondeu (rede, 429, 5xx ou página de manutenção), mesmo após as tentativas. */
export class ErroBcb extends Error {}

type Resposta = { status: number; corpo: string; retryAfter: string | null } | { erroRede: string };

async function consultar(url: string): Promise<Resposta> {
  try {
    const r = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { status: r.status, corpo: await r.text(), retryAfter: r.headers.get("retry-after") };
  } catch (e) {
    const { message, cause } = e as Error & { cause?: { code?: string } };
    return { erroRede: cause?.code ? `${message} (${cause.code})` : message };
  }
}

/** Baixa um intervalo da série. Repete só em erro de rede, 429 e 5xx; 404 = sem dados. */
export async function baixar(codigo: number, ini: DataISO, fim: DataISO): Promise<Ponto[]> {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${codigo}/dados?formato=json&dataInicial=${br(ini)}&dataFinal=${br(fim)}`;
  const falha = (motivo: string) => new ErroBcb(`SGS ${codigo} ${ini}..${fim}: ${motivo}`);

  for (let t = 0; ; t++) {
    const r = await consultar(url);
    let motivo: string;
    let retryAfter = 0;
    if ("erroRede" in r) {
      motivo = r.erroRede;
    } else if (r.status === 404) {
      return [];
    } else if (r.status >= 200 && r.status < 300) {
      return lerPontos(r.corpo, falha);
    } else if (r.status === 429 || r.status >= 500) {
      motivo = `HTTP ${r.status}`;
      retryAfter = lerRetryAfter(r.retryAfter);
    } else {
      throw new Error(`SGS ${codigo} ${ini}..${fim}: HTTP ${r.status}`);
    }

    if (t >= ESPERAS_MS.length) throw falha(`${motivo} após ${t + 1} tentativas`);
    if (retryAfter > RETRY_AFTER_MAX_MS) throw falha(`${motivo}; o BCB pediu espera de ${Math.round(retryAfter / 60_000)} min`);
    const comJitter = ESPERAS_MS[t] * (0.8 + Math.random() * 0.4);
    const ms = Math.max(comJitter, retryAfter);
    console.warn(`SGS ${codigo}: ${motivo}; tentativa ${t + 2} em ${Math.round(ms / 1000)}s`);
    await esperar(ms);
  }
}

function lerPontos(corpo: string, falha: (motivo: string) => Error): Ponto[] {
  let j: unknown;
  try {
    j = JSON.parse(corpo);
  } catch {
    throw falha("resposta 200 que não é JSON");
  }
  if (!Array.isArray(j)) throw falha("resposta 200 em formato inesperado");
  return (j as { data: string; dataFim?: string; valor: string }[]).map((p) => ({
    data: iso(p.data),
    valor: String(p.valor),
    ...(p.dataFim ? { dataFim: iso(p.dataFim) } : {}),
  }));
}

/** Junta por data, em ordem; na mesma data, vale o ponto novo. */
export function juntar(antigos: Ponto[], novos: Ponto[]): Ponto[] {
  return [...new Map([...antigos, ...novos].map((p) => [p.data, p])).values()].sort((a, b) => a.data.localeCompare(b.data));
}

/** O SGS limita consultas de séries diárias a 10 anos: divide em blocos de até 5. */
export function blocos(ini: DataISO, fim: DataISO): [DataISO, DataISO][] {
  const out: [DataISO, DataISO][] = [];
  while (ini <= fim) {
    const ano = Number(ini.slice(0, 4)) + 4;
    const ate = `${ano}-12-31` < fim ? `${ano}-12-31` : fim;
    out.push([ini, ate]);
    ini = somarDias(ate, 1);
  }
  return out;
}

function lerExistente(arquivo: string): Ponto[] {
  if (!fs.existsSync(arquivo)) return [];
  try {
    const { dados } = JSON.parse(fs.readFileSync(arquivo, "utf8")) as ArquivoSerie;
    if (!Array.isArray(dados)) throw new Error("sem o campo dados");
    return dados;
  } catch (e) {
    throw new Error(`${path.basename(arquivo)} ilegível (${(e as Error).message}); restaure pelo git ou apague para baixar tudo de novo`);
  }
}

/** Grava em arquivo temporário e renomeia: uma interrupção nunca deixa a série pela metade. */
function gravar(arquivo: string, arq: ArquivoSerie) {
  const tmp = path.join(path.dirname(arquivo), "..", `.${arq.id}.json.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(arq));
  fs.renameSync(tmp, arquivo);
}

/** Primeiro dia em que vale consultar o BCB de novo, conforme a frequência da série. */
export function proximaConsulta(s: SerieInfo, dir: string): DataISO {
  const ultima = lerExistente(path.join(dir, `${s.id}.json`)).at(-1)?.data;
  return ultima && s.novoDadoAposDias > 0 ? somarDias(ultima, s.novoDadoAposDias) : "";
}

/** Registra (ou limpa, com motivo undefined) a falha do BCB para a API avisar o consumidor. */
export function registrarFalha(dir: string, id: string, motivo: string | undefined) {
  const falhas = lerFalhas(dir);
  if (!motivo && !falhas[id]) return;
  if (motivo) falhas[id] = { desde: falhas[id]?.desde ?? new Date().toISOString(), motivo };
  else delete falhas[id];
  fs.writeFileSync(path.join(dir, ARQUIVO_FALHAS), JSON.stringify(falhas, null, 2));
}

export interface OpcoesIngestao {
  dir: string;
  hoje: DataISO;
  /** Baixa o histórico inteiro mesmo que o arquivo já exista. */
  completo?: boolean;
}

/** Atualiza data/series/<id>.json e devolve um resumo de uma linha. Lança erro sem tocar no arquivo se algo falhar. */
export async function ingerirSerie(s: SerieInfo, { dir, hoje, completo = false }: OpcoesIngestao): Promise<string> {
  const arquivo = path.join(dir, `${s.id}.json`);
  const existentes = lerExistente(arquivo);
  const incremental = !completo && existentes.length > 0;
  const ini = incremental ? somarDias(existentes[existentes.length - 1].data, -DIAS_REVISAO) : s.inicioHistorico;

  const novos: Ponto[] = [];
  for (const [de, ate] of blocos(ini, hoje)) {
    for (const p of await baixar(s.codigoSgs, de, ate)) novos.push(p);
    await esperar(PAUSA_MS);
  }

  if (novos.length === 0) {
    if (!incremental) throw new Error(`SGS ${s.codigoSgs} (${s.id}) veio vazia`);
    return `sem resposta com dados desde ${ini}; arquivo mantido, último ${existentes[existentes.length - 1].data}`;
  }

  const dados = juntar(incremental ? existentes : [], novos);
  if (dados.length < existentes.length) {
    throw new Error(`SGS ${s.codigoSgs} (${s.id}) veio com ${dados.length} pontos, menos que os ${existentes.length} já salvos; arquivo mantido`);
  }
  gravar(arquivo, { id: s.id, codigoSgs: s.codigoSgs, atualizadoEm: new Date().toISOString(), dados });
  return `${dados.length} pontos (+${dados.length - existentes.length}), último ${dados[dados.length - 1].data}`;
}
