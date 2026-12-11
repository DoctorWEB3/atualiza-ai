export interface LinhaMemoria {
  periodo: string; // "2026-01" ou "2026-01-01 a 2026-02-01"
  taxa: string; // % aplicada no período
  fator: string;
  fatorAcumulado: string;
  observacao?: string;
}

export interface ResultadoFator {
  fator: string;
  memoria: LinhaMemoria[];
  avisos: string[];
}
