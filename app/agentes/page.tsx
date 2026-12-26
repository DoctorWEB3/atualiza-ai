import type { Metadata } from "next";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { instrucoes } from "@/lib/agentes";
import { BlocoCodigo } from "../_components/BlocoCodigo";
import { Header } from "../_components/Header";
import { MARCA } from "../_components/marca";
import { Rodape } from "../_components/Secoes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Instruções para agentes · ${MARCA}`,
  description: "Como um agente de IA prepara a carteira Stellar, paga via x402 e usa a API.",
};

export default function Agentes() {
  return (
    <>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo" className="container doc">
        <p className="doc-nota">
          Para o seu agente ler direto: <a href="/llms.txt">/llms.txt</a> (mesmo conteúdo, em texto puro).
        </p>
        <article lang="en">
          <Markdown
            remarkPlugins={[remarkGfm]}
            components={{
              pre: ({ children }) => <BlocoCodigo>{children}</BlocoCodigo>,
              table: ({ children }) => (
                <div className="doc-tabela">
                  <table>{children}</table>
                </div>
              ),
            }}
          >
            {instrucoes()}
          </Markdown>
        </article>
      </main>
      <Rodape />
    </>
  );
}
