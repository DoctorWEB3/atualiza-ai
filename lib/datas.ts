// Datas em ISO (AAAA-MM-DD) e meses em AAAA-MM, sempre em UTC para evitar fuso.

export type DataISO = string; // 2026-01-31
export type Mes = string; // 2026-01

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_MES = /^\d{4}-\d{2}$/;

export function validarData(d: string): DataISO {
  if (!RE_DATA.test(d) || isNaN(Date.parse(d + "T00:00:00Z"))) throw new ErroEntrada(`Data inválida: ${d} (use AAAA-MM-DD)`);
  return d;
}

export function validarMes(m: string): Mes {
  if (!RE_MES.test(m)) throw new ErroEntrada(`Mês inválido: ${m} (use AAAA-MM)`);
  const mes = Number(m.slice(5, 7));
  if (mes < 1 || mes > 12) throw new ErroEntrada(`Mês inválido: ${m}`);
  return m;
}

export class ErroEntrada extends Error {
  status = 400;
}

export class ErroDados extends Error {
  status = 422;
}

/** O dado falta porque o Banco Central está fora do ar. Como todo status >= 400, não é cobrado. */
export class ErroIndisponivel extends Error {
  status = 503;
}

function partes(d: DataISO): [number, number, number] {
  return [Number(d.slice(0, 4)), Number(d.slice(5, 7)), Number(d.slice(8, 10))];
}

function fmt(a: number, m: number, d: number): DataISO {
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function diasNoMes(ano: number, mes: number): number {
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
}

/** Soma meses a um mês AAAA-MM. */
export function somarMeses(m: Mes, n: number): Mes {
  const a = Number(m.slice(0, 4));
  const mm = Number(m.slice(5, 7)) - 1 + n;
  const ano = a + Math.floor(mm / 12);
  const mes = ((mm % 12) + 12) % 12;
  return `${ano}-${String(mes + 1).padStart(2, "0")}`;
}

export function mesDe(d: DataISO): Mes {
  return d.slice(0, 7);
}

/** Lista os meses de ini a fim, inclusive. */
export function mesesEntre(ini: Mes, fim: Mes): Mes[] {
  const out: Mes[] = [];
  for (let m = ini; m <= fim; m = somarMeses(m, 1)) out.push(m);
  return out;
}

/**
 * Soma meses a uma data. Se o dia não existir no mês de destino (29, 30, 31),
 * usa o dia 1º do mês seguinte — regra das datas-base da TR e da poupança.
 */
export function somarMesesData(d: DataISO, n: number): DataISO {
  const [a, m, dia] = partes(d);
  const alvo = somarMeses(fmt(a, m, 1).slice(0, 7), n);
  const ano = Number(alvo.slice(0, 4));
  const mes = Number(alvo.slice(5, 7));
  if (dia <= diasNoMes(ano, mes)) return fmt(ano, mes, dia);
  const prox = somarMeses(alvo, 1);
  return `${prox}-01`;
}

export function somarDias(d: DataISO, n: number): DataISO {
  const t = Date.parse(d + "T00:00:00Z") + n * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

/** Data em Brasília (UTC−3, sem horário de verão desde 2019) de um instante. */
export function dataBrasilia(t: Date): DataISO {
  return new Date(t.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export function diasCorridos(ini: DataISO, fim: DataISO): number {
  return Math.round((Date.parse(fim + "T00:00:00Z") - Date.parse(ini + "T00:00:00Z")) / 86_400_000);
}

// ---------- Calendário de dias úteis (feriados nacionais, critério ANBIMA) ----------

function pascoa(ano: number): DataISO {
  // Algoritmo de Meeus/Jones/Butcher
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return fmt(ano, mes, dia);
}

const cacheFeriados = new Map<number, Set<DataISO>>();

export function feriadosNacionais(ano: number): Set<DataISO> {
  const em = cacheFeriados.get(ano);
  if (em) return em;
  const p = pascoa(ano);
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "12-25"];
  if (ano >= 2024) fixos.push("11-20"); // Consciência Negra (Lei 14.759/2023)
  const s = new Set<DataISO>(fixos.map((md) => `${ano}-${md}`));
  s.add(somarDias(p, -48)); // Carnaval (segunda)
  s.add(somarDias(p, -47)); // Carnaval (terça)
  s.add(somarDias(p, -2)); // Sexta-feira Santa
  s.add(somarDias(p, 60)); // Corpus Christi
  cacheFeriados.set(ano, s);
  return s;
}

export function ehDiaUtil(d: DataISO): boolean {
  const dow = new Date(d + "T00:00:00Z").getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !feriadosNacionais(Number(d.slice(0, 4))).has(d);
}

/** Dias úteis no intervalo [ini, fim) — data inicial inclusive, final exclusive. */
export function diasUteis(ini: DataISO, fim: DataISO): number {
  let n = 0;
  for (let d = ini; d < fim; d = somarDias(d, 1)) if (ehDiaUtil(d)) n++;
  return n;
}
