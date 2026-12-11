"use client";

import { useState, type FormEvent } from "react";
import { IconArrowRight, IconCoin, IconTerminal } from "./Icons";

const INDICES = [
  { id: "ipca", nome: "IPCA" },
  { id: "ipca15", nome: "IPCA-15" },
  { id: "ipcae", nome: "IPCA-E" },
  { id: "inpc", nome: "INPC" },
];

interface Exigencia {
  network?: string;
  amount?: string;
  maxAmountRequired?: string;
  asset?: string;
  payTo?: string;
  extra?: { decimals?: number; name?: string } | null;
}

interface FormaPagamento {
  rede: string;
  valor: string;
  destino?: string;
}

type Estado =
  | { tipo: "vazio" }
  | { tipo: "carregando" }
  | { tipo: "ok"; status: number; dados: Record<string, unknown> }
  | { tipo: "pagamento"; formas: FormaPagamento[]; descricao?: string }
  | { tipo: "erro"; status: number; mensagem: string; detalhes?: string[] };

const REDES: Record<string, string> = {
  "stellar:pubnet": "Stellar",
  "stellar:testnet": "Stellar (testnet)",
  "eip155:8453": "Base",
  "eip155:84532": "Base Sepolia (testnet)",
};

/** Lê o header PAYMENT-REQUIRED (JSON em base64, x402 v2; aceita também o formato v1). */
function lerPagamento(header: string | null): { formas: FormaPagamento[]; descricao?: string } | null {
  if (!header) return null;
  try {
    const bin = atob(header.trim());
    const json = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))) as {
      accepts?: Exigencia[];
      resource?: { description?: string };
    };
    const formas = (json.accepts ?? []).map((a) => {
      const rede = a.network ?? "";
      const bruto = a.amount ?? a.maxAmountRequired ?? "";
      // USDC: 7 casas na Stellar, 6 nas redes EVM.
      const casas = a.extra?.decimals ?? (rede.startsWith("stellar") ? 7 : rede.startsWith("eip155") ? 6 : undefined);
      let valor = bruto;
      if (/^\d+$/.test(bruto) && casas !== undefined) {
        const n = Number(bruto) / 10 ** casas;
        valor = `${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: casas })} USDC`;
      }
      return { rede: REDES[rede] ?? rede, valor, destino: a.payTo };
    });
    // Stellar primeiro.
    formas.sort((x, y) => Number(!x.rede.startsWith("Stellar")) - Number(!y.rede.startsWith("Stellar")));
    return { formas, descricao: json.resource?.description };
  } catch {
    return null;
  }
}

function reais(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) ? n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : String(v ?? "—");
}

function encurtar(s: string) {
  return s.length > 18 ? `${s.slice(0, 8)}…${s.slice(-6)}` : s;
}

export function Playground({ precoAtualizar }: { precoAtualizar: string }) {
  const [indice, setIndice] = useState("ipca");
  const [valor, setValor] = useState("1000");
  const [inicio, setInicio] = useState("2026-01-01");
  const [fim, setFim] = useState("2026-03-31");
  const [estado, setEstado] = useState<Estado>({ tipo: "vazio" });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEstado({ tipo: "carregando" });
    try {
      const r = await fetch("/api/atualizar", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ regime: "indice", indice, valor: Number(valor), data_inicial: inicio, data_final: fim }),
      });
      if (r.status === 402) {
        const p = lerPagamento(r.headers.get("PAYMENT-REQUIRED"));
        setEstado({
          tipo: "pagamento",
          formas: p?.formas.length ? p.formas : [{ rede: "USDC", valor: precoAtualizar }],
          descricao: p?.descricao,
        });
        return;
      }
      const dados = (await r.json().catch(() => ({}))) as Record<string, unknown>;
      if (r.ok) setEstado({ tipo: "ok", status: r.status, dados });
      else
        setEstado({
          tipo: "erro",
          status: r.status,
          mensagem: typeof dados.erro === "string" ? dados.erro : `A API respondeu com status ${r.status}.`,
          detalhes: Array.isArray(dados.detalhes) ? (dados.detalhes as string[]) : undefined,
        });
    } catch {
      setEstado({ tipo: "erro", status: 0, mensagem: "Não foi possível falar com a API. Verifique a conexão e tente de novo." });
    }
  }

  return (
    <section className="section" aria-labelledby="testar-titulo" id="testar">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">Testar a API</span>
          <h2 className="section-title" id="testar-titulo">
            Faça uma chamada real
          </h2>
          <p className="section-lead">
            O formulário chama <code className="mono">POST /api/atualizar</code> daqui mesmo. Sem pagamento, você vê a
            resposta 402 que um agente receberia.
          </p>
        </div>

        <div className="playground">
          <form className="card form" onSubmit={enviar}>
            <div className="form-row">
              <div className="field">
                <label htmlFor="pg-regime">Regime</label>
                <input id="pg-regime" className="input mono" value="indice" readOnly />
              </div>
              <div className="field">
                <label htmlFor="pg-indice">Índice</label>
                <select id="pg-indice" className="input" value={indice} onChange={(e) => setIndice(e.target.value)}>
                  {INDICES.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="pg-valor">Valor original</label>
              <div className="input-prefix">
                <span aria-hidden="true">R$</span>
                <input
                  id="pg-valor"
                  className="input"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  required
                  value={valor}
                  onChange={(e) => setValor(e.target.value)}
                />
              </div>
            </div>
            <div className="form-row">
              <div className="field">
                <label htmlFor="pg-inicio">Data inicial</label>
                <input id="pg-inicio" className="input" type="date" required value={inicio} onChange={(e) => setInicio(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="pg-fim">Data final</label>
                <input id="pg-fim" className="input" type="date" required min={inicio} value={fim} onChange={(e) => setFim(e.target.value)} />
              </div>
            </div>
            <div className="form-foot">
              <button type="submit" className="btn btn-primary" disabled={estado.tipo === "carregando"}>
                {estado.tipo === "carregando" ? "Enviando…" : "Enviar requisição"}
                <IconArrowRight />
              </button>
              <span className="form-hint">{precoAtualizar} por chamada paga</span>
            </div>
          </form>

          <div className="card result" aria-live="polite" aria-busy={estado.tipo === "carregando"}>
            <Resultado estado={estado} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Resultado({ estado }: { estado: Estado }) {
  if (estado.tipo === "vazio" || estado.tipo === "carregando") {
    return (
      <>
        <div className="result-head">
          <span>Resposta</span>
        </div>
        <div className="result-empty">
          <div>
            <IconTerminal />
            {estado.tipo === "carregando" ? "Aguardando a API…" : "Preencha o formulário e envie para ver a resposta aqui."}
          </div>
        </div>
      </>
    );
  }

  if (estado.tipo === "pagamento") {
    return (
      <>
        <div className="result-head">
          <span className="status-pill pay">402</span>
          <span>Payment Required</span>
        </div>
        <div className="result-body paywall">
          <span className="paywall-icon">
            <IconCoin />
          </span>
          <h3>Esta rota é paga via x402</h3>
          <p>
            A API respondeu com o preço em vez do cálculo. Um agente com cliente x402 paga em USDC e repete a chamada
            automaticamente. Veja como em <a href="/api/docs">/api/docs</a>.
          </p>
          <dl>
            {estado.formas.map((f, i) => (
              <div key={i} style={{ display: "contents" }}>
                <dt>Preço</dt>
                <dd className="price-big">{f.valor}</dd>
                <dt>Rede</dt>
                <dd>{f.rede}</dd>
                {f.destino ? (
                  <>
                    <dt>Destino</dt>
                    <dd title={f.destino}>{encurtar(f.destino)}</dd>
                  </>
                ) : null}
              </div>
            ))}
          </dl>
        </div>
      </>
    );
  }

  if (estado.tipo === "erro") {
    return (
      <>
        <div className="result-head">
          <span className="status-pill err">{estado.status || "—"}</span>
          <span>{estado.status ? "Erro" : "Falha de rede"}</span>
        </div>
        <div className="result-body result-error">
          <p>{estado.mensagem}</p>
          {estado.detalhes?.length ? (
            <ul>
              {estado.detalhes.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </>
    );
  }

  const d = estado.dados;
  return (
    <>
      <div className="result-head">
        <span className="status-pill ok">{estado.status}</span>
        <span>OK · application/json</span>
      </div>
      <div className="result-body">
        <div className="result-figures">
          <div className="figure">
            <span>Valor original</span>
            <strong>{reais(d.valor_original)}</strong>
          </div>
          <div className="figure">
            <span>Valor corrigido</span>
            <strong className="accent">{reais(d.valor_corrigido)}</strong>
          </div>
          <div className="figure">
            <span>Fator</span>
            <strong className="mono">{String(d.fator_correcao ?? "—")}</strong>
          </div>
        </div>
        <pre className="result-json">{JSON.stringify(d, null, 2)}</pre>
      </div>
    </>
  );
}
