import fs from "node:fs";
import path from "node:path";
import { Decimal } from "../decimal";
import { ErroDados, ErroIndisponivel, dataBrasilia, ehDiaUtil, somarDias, type DataISO, type Mes } from "../datas";
import { serie, serieLiberada } from "./config";

/** Um ponto da série. Mensal: data = AAAA-MM-01. Período: tem dataFim. */
export interface Ponto {
  data: DataISO;
  valor: string;
  dataFim?: DataISO;
}

export interface ArquivoSerie {
  id: string;
  codigoSgs: number;
  atualizadoEm: string;
  dados: Ponto[];
}

/** Séries que o BCB não respondeu na última ingestão (id -> desde quando). Gravado junto das séries. */
export type Falhas = Record<string, { desde: string; motivo: string }>;
export const ARQUIVO_FALHAS = "_falhas.json";

export function lerFalhas(dir: string): Falhas {
  const f = path.join(dir, ARQUIVO_FALHAS);
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as Falhas) : {};
}

export class ErroSerieSuspensa extends Error {
  status = 403;
}

/** Fonte de dados das séries. Em produção lê data/series/*.json; nos testes, memória. */
export interface Store {
  pontos(id: string): Ponto[];
  atualizadoEm(id: string): string | undefined;
  /** Desde quando o BCB não responde para esta série, se for o caso. */
  falhaDesde(id: string): string | undefined;
}

export class StoreArquivos implements Store {
  private cache = new Map<string, ArquivoSerie>();
  private falhas?: Falhas;
  constructor(private dir = path.join(process.cwd(), "data", "series")) {}

  private carregar(id: string): ArquivoSerie {
    const em = this.cache.get(id);
    if (em) return em;
    const f = path.join(this.dir, `${id}.json`);
    if (!fs.existsSync(f)) throw new ErroDados(`Série ${id} ainda não foi carregada (rode npm run ingest)`);
    const arq = JSON.parse(fs.readFileSync(f, "utf8")) as ArquivoSerie;
    this.cache.set(id, arq);
    return arq;
  }

  pontos(id: string) {
    return this.carregar(id).dados;
  }

  atualizadoEm(id: string) {
    return this.carregar(id).atualizadoEm;
  }

  falhaDesde(id: string) {
    this.falhas ??= lerFalhas(this.dir);
    return this.falhas[id]?.desde;
  }
}

export class StoreMemoria implements Store {
  constructor(
    private dados: Record<string, Ponto[]>,
    private atualizado: Record<string, string> = {},
    private falhas: Record<string, string> = {},
  ) {}
  pontos(id: string) {
    const p = this.dados[id];
    if (!p) throw new ErroDados(`Série ${id} sem dados`);
    return p;
  }
  atualizadoEm(id: string): string | undefined {
    return this.atualizado[id];
  }
  falhaDesde(id: string): string | undefined {
    return this.falhas[id];
  }
}

// ---------- Acesso tipado ----------

export class Series {
  private idx = new Map<string, Map<string, Ponto>>();
  constructor(private store: Store) {}

  private garantir(id: string) {
    serie(id);
    if (!serieLiberada(id)) {
      throw new ErroSerieSuspensa(`A série ${id} está suspensa até a confirmação da licença de uso.`);
    }
  }

  private indice(id: string): Map<string, Ponto> {
    this.garantir(id);
    let m = this.idx.get(id);
    if (!m) {
      m = new Map(this.store.pontos(id).map((p) => [p.data, p]));
      this.idx.set(id, m);
    }
    return m;
  }

  /** Variação mensal de um mês (AAAA-MM). */
  mensal(id: string, mes: Mes): Decimal {
    const p = this.indice(id).get(`${mes}-01`);
    if (!p) throw this.semDado(id, `${mes}-01`, `${serie(id).nome}: não há dado para ${mes}. Último mês disponível: ${this.ultimo(id)?.data.slice(0, 7) ?? "nenhum"}.`);
    return new Decimal(p.valor);
  }

  /** Valor de um dia exato, se houver. */
  diario(id: string, data: DataISO): Decimal | undefined {
    const p = this.indice(id).get(data);
    return p && new Decimal(p.valor);
  }

  /** Valores diários no intervalo [ini, fim). */
  diarios(id: string, ini: DataISO, fim: DataISO): { data: DataISO; valor: Decimal }[] {
    this.indice(id);
    return this.store
      .pontos(id)
      .filter((p) => p.data >= ini && p.data < fim)
      .map((p) => ({ data: p.data, valor: new Decimal(p.valor) }));
  }

  /** Lança ErroDados se o último dia útil de [ini, fim) for posterior ao último dado da série. */
  exigirDiasUteis(id: string, ini: DataISO, fim: DataISO) {
    this.garantir(id);
    let d = somarDias(fim, -1);
    while (d >= ini && !ehDiaUtil(d)) d = somarDias(d, -1);
    if (d < ini) return; // nenhum dia útil no período
    const ultima = this.ultimaData(id);
    if (!ultima || d > ultima) {
      throw this.semDado(id, d, `${serie(id).nome}: o período pedido exige dados até ${d}, ainda não disponíveis; último dado: ${ultima ?? "nenhum"}.`);
    }
  }

  /** Taxa do período que começa na data informada (TR, poupança). */
  periodo(id: string, inicio: DataISO): { inicio: DataISO; fim: DataISO; valor: Decimal } {
    const p = this.indice(id).get(inicio);
    if (!p || !p.dataFim) throw this.semDado(id, inicio, `${serie(id).nome}: não há taxa para o período iniciado em ${inicio}.`);
    return { inicio, fim: p.dataFim, valor: new Decimal(p.valor) };
  }

  ultimo(id: string): Ponto | undefined {
    const pts = this.store.pontos(id);
    return pts[pts.length - 1];
  }

  /** Erro para dado ausente: 503 se ele falta porque o BCB está fora do ar; senão, 422 com a mensagem informada. */
  semDado(id: string, data: DataISO, mensagem: string): Error {
    const ultima = this.ultimaData(id);
    const podeExistir = data <= dataBrasilia(new Date()) && (!ultima || data > ultima);
    return podeExistir && this.falhaDesde(id) ? new ErroIndisponivel(this.avisoForaDoAr(id)) : new ErroDados(mensagem);
  }

  falhaDesde(id: string) {
    return this.store.falhaDesde(id);
  }

  avisoForaDoAr(id: string): string {
    return `${serie(id).nome}: o serviço do Banco Central está fora do ar no momento para este índice. Tente novamente em breve. Último dado disponível: ${this.ultimaData(id) ?? "nenhum"}.`;
  }

  /** Data do último ponto da série. */
  ultimaData(id: string): DataISO | undefined {
    return this.ultimo(id)?.data;
  }

  atualizadoEm(id: string) {
    return this.store.atualizadoEm(id);
  }
}
