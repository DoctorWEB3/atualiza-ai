import fs from "node:fs";
import path from "node:path";
import { Decimal } from "../decimal";
import { ErroDados, type DataISO, type Mes } from "../datas";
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

export class ErroSerieSuspensa extends Error {
  status = 403;
}

/** Fonte de dados das séries. Em produção lê data/series/*.json; nos testes, memória. */
export interface Store {
  pontos(id: string): Ponto[];
  atualizadoEm(id: string): string | undefined;
}

export class StoreArquivos implements Store {
  private cache = new Map<string, ArquivoSerie>();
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
}

export class StoreMemoria implements Store {
  constructor(private dados: Record<string, Ponto[]>) {}
  pontos(id: string) {
    const p = this.dados[id];
    if (!p) throw new ErroDados(`Série ${id} sem dados`);
    return p;
  }
  atualizadoEm() {
    return "teste";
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
    if (!p) throw new ErroDados(`${serie(id).nome}: não há dado para ${mes}. Último mês disponível: ${this.ultimo(id)?.data.slice(0, 7) ?? "nenhum"}.`);
    return new Decimal(p.valor);
  }

  /** Valor de um dia; se não houver, volta até achar (fins de semana, feriados). */
  diarioOuAnterior(id: string, data: DataISO, maxDias = 10): { data: DataISO; valor: Decimal } {
    const m = this.indice(id);
    let d = data;
    for (let i = 0; i <= maxDias; i++) {
      const p = m.get(d);
      if (p) return { data: d, valor: new Decimal(p.valor) };
      d = new Date(Date.parse(d + "T00:00:00Z") - 86_400_000).toISOString().slice(0, 10);
    }
    throw new ErroDados(`${serie(id).nome}: sem cotação em ${data} nem nos ${maxDias} dias anteriores.`);
  }

  /** Valores diários no intervalo [ini, fim). */
  diarios(id: string, ini: DataISO, fim: DataISO): { data: DataISO; valor: Decimal }[] {
    this.indice(id);
    return this.store
      .pontos(id)
      .filter((p) => p.data >= ini && p.data < fim)
      .map((p) => ({ data: p.data, valor: new Decimal(p.valor) }));
  }

  /** Taxa do período que começa na data informada (TR, poupança). */
  periodo(id: string, inicio: DataISO): { inicio: DataISO; fim: DataISO; valor: Decimal } {
    const p = this.indice(id).get(inicio);
    if (!p || !p.dataFim) throw new ErroDados(`${serie(id).nome}: não há taxa para o período iniciado em ${inicio}.`);
    return { inicio, fim: p.dataFim, valor: new Decimal(p.valor) };
  }

  ultimo(id: string): Ponto | undefined {
    const pts = this.store.pontos(id);
    return pts[pts.length - 1];
  }

  atualizadoEm(id: string) {
    return this.store.atualizadoEm(id);
  }
}
