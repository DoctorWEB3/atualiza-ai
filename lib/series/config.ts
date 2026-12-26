// Catálogo das séries usadas pela API. Os códigos ficam só aqui.
// Fonte dos dados: API SGS do Banco Central (dados abertos).

export type Periodicidade = "mensal" | "diaria" | "periodo"; // "periodo" = taxa com data inicial e final (TR, poupança)

export interface SerieInfo {
  id: string; // nome usado na API
  codigoSgs: number;
  nome: string;
  periodicidade: Periodicidade;
  unidade: string;
  fonteOriginal: string;
  inicioHistorico: string; // AAAA-MM-DD, para a ingestão
  /**
   * Frequência de atualização: dias entre a data do último ponto salvo e o primeiro dia em que o próximo pode existir.
   * 0 = muda todo dia útil, consulta sempre. Nas demais, a ingestão só consulta a partir desse dia, até o dado chegar.
   * Os valores são folgados (contam do fim do período de coleta, antes da publicação) para nunca atrasar um dado novo.
   */
  novoDadoAposDias: number;
  /** Séries cuja revenda depende de licença ainda não confirmada: desligadas por padrão. */
  licencaPendente?: boolean;
}

export const SERIES: SerieInfo[] = [
  { id: "ipca", codigoSgs: 433, nome: "IPCA", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "IBGE", inicioHistorico: "1980-01-01", novoDadoAposDias: 59 },
  { id: "ipca15", codigoSgs: 7478, nome: "IPCA-15", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "IBGE", inicioHistorico: "2000-05-01", novoDadoAposDias: 43 },
  { id: "ipcae", codigoSgs: 10764, nome: "IPCA-E", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "IBGE", inicioHistorico: "1992-01-01", novoDadoAposDias: 100 },
  { id: "inpc", codigoSgs: 188, nome: "INPC", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "IBGE", inicioHistorico: "1979-04-01", novoDadoAposDias: 59 },
  { id: "igpm", codigoSgs: 189, nome: "IGP-M", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "FGV", inicioHistorico: "1989-06-01", novoDadoAposDias: 48, licencaPendente: true },
  { id: "igpdi", codigoSgs: 190, nome: "IGP-DI", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "FGV", inicioHistorico: "1944-02-01", novoDadoAposDias: 59, licencaPendente: true },
  { id: "igp10", codigoSgs: 7447, nome: "IGP-10", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "FGV", inicioHistorico: "1994-01-01", novoDadoAposDias: 38, licencaPendente: true },
  { id: "taxa_legal", codigoSgs: 29543, nome: "Taxa Legal (Res. CMN 5.171/2024)", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "BCB", inicioHistorico: "2024-08-01", novoDadoAposDias: 28 },
  { id: "selic_mensal", codigoSgs: 4390, nome: "Selic acumulada no mês", periodicidade: "mensal", unidade: "% a.m.", fonteOriginal: "BCB", inicioHistorico: "1986-07-01", novoDadoAposDias: 0 },
  { id: "selic_anual", codigoSgs: 1178, nome: "Selic anualizada base 252", periodicidade: "diaria", unidade: "% a.a.", fonteOriginal: "BCB", inicioHistorico: "1986-06-04", novoDadoAposDias: 0 },
  { id: "cdi_anual", codigoSgs: 4389, nome: "CDI anualizado base 252", periodicidade: "diaria", unidade: "% a.a.", fonteOriginal: "B3 (via BCB)", inicioHistorico: "1986-03-06", novoDadoAposDias: 0, licencaPendente: true },
  { id: "tr", codigoSgs: 226, nome: "TR por período", periodicidade: "periodo", unidade: "% no período", fonteOriginal: "BCB", inicioHistorico: "1991-02-01", novoDadoAposDias: 0 },
  { id: "poupanca_antiga", codigoSgs: 25, nome: "Poupança — depósitos até 03/05/2012", periodicidade: "periodo", unidade: "% no período", fonteOriginal: "BCB", inicioHistorico: "1991-02-01", novoDadoAposDias: 0 },
  { id: "poupanca_nova", codigoSgs: 195, nome: "Poupança — depósitos desde 04/05/2012", periodicidade: "periodo", unidade: "% no período", fonteOriginal: "BCB", inicioHistorico: "2012-05-04", novoDadoAposDias: 0 },
  { id: "ptax_usd_venda", codigoSgs: 1, nome: "Dólar PTAX venda", periodicidade: "diaria", unidade: "R$/US$", fonteOriginal: "BCB", inicioHistorico: "1984-11-28", novoDadoAposDias: 0 },
  { id: "ptax_usd_compra", codigoSgs: 10813, nome: "Dólar PTAX compra", periodicidade: "diaria", unidade: "R$/US$", fonteOriginal: "BCB", inicioHistorico: "1984-11-28", novoDadoAposDias: 0 },
  { id: "ptax_eur_venda", codigoSgs: 21619, nome: "Euro PTAX venda", periodicidade: "diaria", unidade: "R$/€", fonteOriginal: "BCB", inicioHistorico: "1999-01-04", novoDadoAposDias: 0 },
  { id: "ptax_eur_compra", codigoSgs: 21620, nome: "Euro PTAX compra", periodicidade: "diaria", unidade: "R$/€", fonteOriginal: "BCB", inicioHistorico: "1999-01-04", novoDadoAposDias: 0 },
];

export const INDICES_PRECO = ["ipca", "ipca15", "ipcae", "inpc", "igpm", "igpdi", "igp10"] as const;
export type IndicePreco = (typeof INDICES_PRECO)[number];

export function serie(id: string): SerieInfo {
  const s = SERIES.find((x) => x.id === id);
  if (!s) throw new Error(`Série desconhecida: ${id}`);
  return s;
}

/** Séries com licença pendente só respondem se a flag estiver ligada. */
export function serieLiberada(id: string): boolean {
  const s = serie(id);
  if (!s.licencaPendente) return true;
  return process.env.HABILITAR_SERIES_LICENCIADAS === "true";
}
