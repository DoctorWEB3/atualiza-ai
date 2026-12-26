import { CodePanel } from "./CodePanel";
import { IconArrowRight, IconBook, IconCheck } from "./Icons";
import { realcarJson, realcarShell } from "./realce";

const REQUISICAO = `curl -X POST https://SEU-DOMINIO/api/atualizar \\
  -H "content-type: application/json" \\
  -d '{
    "regime": "indice",
    "indice": "ipca",
    "valor": 1000,
    "data_inicial": "2026-01-01",
    "data_final": "2026-03-31"
  }'`;

// Resposta real do cálculo (R$ 1.000, IPCA, jan–mar/2026), resumida.
const RESPOSTA = `{
  "regime": "indice",
  "valor_original": "1000.00",
  "fator_correcao": "1.0192139433",
  "valor_corrigido": "1019.21",
  "juros_valor": "0.00",
  "valor_total": "1019.21",
  "memoria": {
    "correcao": [
      { "periodo": "2026-01", "taxa": "0.33", "fatorAcumulado": "1.0033" },
      { "periodo": "2026-02", "taxa": "0.7", "fatorAcumulado": "1.0103231" },
      { "periodo": "2026-03", "taxa": "0.88", "fatorAcumulado": "1.0192139433" }
    ],
    "juros": []
  },
  "avisos": []
}`;

export function Hero({ precoAtualizar }: { precoAtualizar: string }) {
  return (
    <section className="hero" id="topo">
      <div className="container hero-grid">
        <div>
          <span className="badge">
            <span className="badge-dot" aria-hidden="true" />
            Pagamento por chamada · USDC na Stellar
          </span>
          <h1 className="hero-title">
            Correção monetária oficial, <span className="grad">sob demanda</span>, para agentes de IA
          </h1>
          <p className="hero-sub">
            Séries do Banco Central e memória de cálculo em JSON, cobradas por requisição via x402.
          </p>
          <div className="hero-actions">
            <a href="/api/docs" className="btn btn-primary">
              <IconBook />
              Ver documentação
            </a>
            <a href="#testar" className="btn btn-secondary">
              Testar a API
              <IconArrowRight />
            </a>
            <a href="/agentes" className="btn btn-secondary">
              Instruções para agentes
            </a>
          </div>
          <div className="hero-meta">
            <span>
              <IconCheck /> Sem cadastro nem chave de API
            </span>
            <span>
              <IconCheck /> Erro de entrada não é cobrado
            </span>
          </div>
        </div>

        <CodePanel
          titulo="Exemplo de chamada"
          abas={[
            {
              id: "req",
              rotulo: "Requisição",
              texto: REQUISICAO,
              conteudo: realcarShell(REQUISICAO),
              rodape: (
                <>
                  <span>POST /api/atualizar</span>
                  <span aria-hidden="true">·</span>
                  <span>{precoAtualizar} por chamada</span>
                </>
              ),
            },
            {
              id: "res",
              rotulo: "Resposta",
              texto: RESPOSTA,
              conteudo: realcarJson(RESPOSTA, "valor_corrigido"),
              rodape: (
                <>
                  <span className="ok">200 OK</span>
                  <span aria-hidden="true">·</span>
                  <span>application/json</span>
                </>
              ),
            },
          ]}
        />
      </div>
    </section>
  );
}
