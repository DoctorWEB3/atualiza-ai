import type { ReactNode } from "react";
import { IconBot, IconChart, IconCoin, IconInfo, IconLock, IconReceipt } from "./Icons";
import { GITHUB_URL, MARCA } from "./marca";

function Cabecalho({ rotulo, titulo, texto, id }: { rotulo: string; titulo: string; texto?: string; id: string }) {
  return (
    <div className="section-head">
      <span className="eyebrow">{rotulo}</span>
      <h2 className="section-title" id={id}>
        {titulo}
      </h2>
      {texto ? <p className="section-lead">{texto}</p> : null}
    </div>
  );
}

/* ---------- Faixa de números ---------- */

export function Numeros({ precoMinimo }: { precoMinimo: string }) {
  const itens: { valor: string; rotulo: string; cls?: string }[] = [
    { valor: "8", rotulo: "regimes de cálculo", cls: "accent" },
    { valor: "BCB", rotulo: "séries oficiais (SGS)" },
    { valor: precoMinimo, rotulo: "a partir de, por chamada", cls: "accent" },
    { valor: "Stellar", rotulo: "liquidação em USDC", cls: "blue" },
  ];
  return (
    <section className="stats" aria-label="Números">
      <div className="container stats-grid">
        {itens.map((i) => (
          <div className="stat" key={i.rotulo}>
            <span className={`stat-value ${i.cls ?? ""}`}>{i.valor}</span>
            <span className="stat-label">{i.rotulo}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- Como funciona ---------- */

export function ComoFunciona() {
  const passos: { icone: ReactNode; azul?: boolean; titulo: string; texto: ReactNode }[] = [
    {
      icone: <IconBot />,
      titulo: "O agente chama a rota",
      texto: (
        <>
          Um <code>POST /api/atualizar</code> com o JSON do cálculo. Sem cadastro, conta ou chave de API.
        </>
      ),
    },
    {
      icone: <IconReceipt />,
      azul: true,
      titulo: "Recebe 402 com o preço",
      texto: (
        <>
          O header <code>PAYMENT-REQUIRED</code> informa valor, rede e carteira de destino, no padrão x402.
        </>
      ),
    },
    {
      icone: <IconCoin />,
      azul: true,
      titulo: "Paga em USDC",
      texto: <>O cliente x402 assina o pagamento na Stellar e repete a mesma chamada com o comprovante.</>,
    },
    {
      icone: <IconChart />,
      titulo: "Recebe o cálculo",
      texto: <>Resposta 200 com valor corrigido, fator e memória mês a mês. A liquidação só ocorre se der certo.</>,
    },
  ];
  return (
    <section className="section" aria-labelledby="como-funciona-titulo" id="como-funciona">
      <div className="container">
        <Cabecalho
          id="como-funciona-titulo"
          rotulo="Como funciona"
          titulo="Do pedido ao resultado em quatro passos"
          texto="O protocolo x402 usa o próprio status HTTP 402 para cobrar. O agente paga só o que usa, sem assinatura."
        />
        <ol className="steps">
          {passos.map((p, i) => (
            <li className="card step" key={p.titulo}>
              <div className="step-top">
                <span className={`step-icon ${p.azul ? "blue" : ""}`}>{p.icone}</span>
                <span className="step-num">0{i + 1}</span>
              </div>
              <h3>{p.titulo}</h3>
              <p>{p.texto}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------- Preços ---------- */

export function Precos({ precos }: { precos: { atualizar: string; indices: string; ptax: string } }) {
  const pagas = [
    { metodo: "POST", rota: "/api/atualizar", preco: precos.atualizar, texto: "Atualiza um valor em 8 regimes e devolve a memória de cálculo.", destaque: true },
    { metodo: "GET", rota: "/api/indices", preco: precos.indices, texto: "Série oficial do Banco Central para o período pedido." },
    { metodo: "GET", rota: "/api/ptax", preco: precos.ptax, texto: "Cotação PTAX (USD e EUR, compra e venda) e conversão." },
  ];
  return (
    <section className="section" aria-labelledby="precos-titulo" id="precos">
      <div className="container">
        <Cabecalho
          id="precos-titulo"
          rotulo="Preços"
          titulo="Pague por chamada, em USDC"
          texto="Sem plano mensal nem mínimo. O preço vem no próprio 402, então o agente decide antes de pagar."
        />
        <div className="pricing">
          {pagas.map((p) => (
            <article className={`card price ${p.destaque ? "featured" : ""}`} key={p.rota}>
              {p.destaque ? <span className="price-tag">Cálculo completo</span> : null}
              <div className="price-route">
                <span className={`method ${p.metodo.toLowerCase()}`}>{p.metodo}</span>
                <span className="price-path">{p.rota}</span>
              </div>
              <p className="price-amount">
                {p.preco}
                <small>/ chamada</small>
              </p>
              <p className="price-desc">{p.texto}</p>
            </article>
          ))}
          <article className="card price">
            <div className="price-route">
              <span className="method get">GET</span>
              <span className="price-path">Rotas abertas</span>
            </div>
            <p className="price-amount price-free">Grátis</p>
            <ul className="price-free-list">
              <li>
                <a href="/api/docs">/api/docs</a>
                <span>documentação</span>
              </li>
              <li>
                <a href="/api/health">/api/health</a>
                <span>situação das séries</span>
              </li>
              <li>
                <a href="/.well-known/x402">/.well-known/x402</a>
                <span>manifesto</span>
              </li>
            </ul>
          </article>
        </div>
        <p className="pricing-note">
          <IconLock />
          <span>
            A cobrança só é liquidada quando a resposta é bem-sucedida (status abaixo de 400). Erro de entrada ou falta de
            dado não custa nada ao agente.
          </span>
        </p>
      </div>
    </section>
  );
}

/* ---------- Regimes ---------- */

const REGIMES = [
  { id: "indice", titulo: "Índices de preço", texto: "IPCA, IPCA-15, IPCA-E e INPC, com convenção de meses, defasagem, piso nominal, juros e multa." },
  { id: "civil_lei_14905", titulo: "Lei 14.905/2024", texto: "IPCA + Taxa Legal (arts. 389 e 406 do Código Civil), a partir de 30/08/2024." },
  { id: "selic_diaria", titulo: "Selic diária", texto: "Capitalizada por dia útil, base 252, com os truncamentos da B3." },
  { id: "selic_tributaria", titulo: "Selic tributária", texto: "Juros de tributo federal (+1% no mês do pagamento) e multa de 0,33% ao dia, até 20%." },
  { id: "selic_simples", titulo: "Selic simples", texto: "Soma simples da Selic mensal, critério usado em decisões judiciais." },
  { id: "fazenda_publica", titulo: "Fazenda Pública", texto: "EC 113/2021: Selic até 08/2025; depois, IPCA-15 + Taxa Legal." },
  { id: "tr", titulo: "TR", texto: "Âncora final (como a Calculadora do Cidadão) ou inicial (como a B3)." },
  { id: "poupanca", titulo: "Poupança", texto: "Crédito no aniversário; regra antiga até 03/05/2012 e nova depois." },
];

export function Regimes() {
  return (
    <section className="section" aria-labelledby="regimes-titulo" id="regimes">
      <div className="container">
        <Cabecalho
          id="regimes-titulo"
          rotulo="Regimes suportados"
          titulo="Os critérios que o mercado e o Judiciário usam"
          texto="Escolha o critério no campo regime do corpo da requisição. Cada resposta traz a metodologia aplicada."
        />
        <div className="regimes">
          {REGIMES.map((r) => (
            <article className="card regime" key={r.id}>
              <code>{r.id}</code>
              <h3>{r.titulo}</h3>
              <p>{r.texto}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- Rodapé ---------- */

export function Rodape() {
  const ano = new Date().getFullYear();
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <strong className="footer-name">{MARCA}</strong>
            <p>
              Fonte dos dados:{" "}
              <a href="https://www3.bcb.gov.br/sgspub/" target="_blank" rel="noreferrer" className="footer-inline">
                Banco Central do Brasil – SGS
              </a>
              . Os resultados são informativos: o critério aplicável depende do contrato, da decisão ou da norma.
            </p>
          </div>
          <nav className="footer-links" aria-label="Rodapé">
            <a href="/api/docs">Documentação</a>
            <a href="/.well-known/x402">Manifesto x402</a>
            <a href="/api/health">Status</a>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer">
              GitHub
            </a>
          </nav>
        </div>
        <div className="footer-note">
          <span>
            © {ano} {MARCA}
          </span>
          <span className="footer-x402">
            <IconInfo /> Pagamentos via protocolo x402
          </span>
        </div>
      </div>
    </footer>
  );
}
