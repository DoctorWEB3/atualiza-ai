# API de índices e atualização monetária (x402)

API paga por chamada, feita para agentes de IA: séries oficiais do Banco Central e cálculos de correção monetária, juros, TR, poupança e PTAX, com memória de cálculo. O agente paga em USDC via protocolo x402, na Stellar ou na Base. **Começa na testnet.**

| Rota | Método | Preço padrão | O que faz |
|---|---|---|---|
| `/api/atualizar` | POST | US$ 0,05 | Atualiza um valor (8 regimes) e devolve memória de cálculo |
| `/api/indices` | GET | US$ 0,002 | Série oficial por período |
| `/api/ptax` | GET | US$ 0,002 | PTAX (USD/EUR, compra/venda) e conversão |
| `/api/docs`, `/api/health`, `/.well-known/x402` | GET | grátis | Documentação, situação das séries, manifesto x402 |
| `/llms.txt`, `/agentes` | GET | grátis | Instruções para o agente do consumidor (texto e página), geradas de `content/agentes.md` |

A cobrança só é liquidada quando a resposta é bem-sucedida (status < 400): erro de entrada ou falta de dado não cobra o agente.

## Regimes de `/api/atualizar`

- `indice` — IPCA, IPCA-15, IPCA-E, INPC (e IGP-M/IGP-DI/IGP-10 quando liberados), com `convencao` (`cidadao`: inclui mês inicial e final; `vencimento`: exclui o inicial), `defasagem_meses`, `piso_nominal` (Tema 678 do STJ), juros `simples`, `compostos` ou `taxa_legal` e multa.
- `civil_lei_14905` — IPCA + Taxa Legal (arts. 389 e 406 do CC), desde 30/08/2024.
- `selic_diaria` — Selic capitalizada por dia útil (base 252, truncamentos da B3).
- `selic_tributaria` — juros de tributo federal (Selic do mês seguinte ao vencimento até o anterior ao pagamento + 1%) e multa de 0,33%/dia até 20%.
- `selic_simples` — soma simples da Selic mensal (critério judicial). O mês corrente entra com o valor parcial do BCB e a resposta avisa.
- `fazenda_publica` — EC 113/2021: Selic até 08/2025; depois IPCA-15 + Taxa Legal.
- `tr` — `ancora: "final"` (padrão, igual à Calculadora do Cidadão) ou `"inicial"` (B3).
- `poupanca` — crédito só no aniversário; regra antiga até 03/05/2012, nova depois.

Exemplo:

```bash
curl -X POST https://SEU-DOMINIO/api/atualizar -H "content-type: application/json" \
  -d '{"regime":"indice","indice":"ipca","valor":1000,"data_inicial":"2026-01-01","data_final":"2026-03-31"}'
```

## Testes de validação

`npm test` confere os cálculos contra resultados oficiais: TR de 01/01 a 01/03/2026 = R$ 1.002,93 e de 01/01 a 15/02/2026 = R$ 1.002,47 (Calculadora do Cidadão); poupança de R$ 15.632,54 de 28/06/2014 a 28/07/2018 = R$ 20.737,55; Taxa Legal de 09/2025 recalculada = 1,305984%; IPCA e IGP-M de jan. a mar./2026 nas duas convenções.

## Rodar no computador

```bash
npm install
npm run ingest              # atualiza data/series (só o que falta; -- --full baixa o histórico inteiro)
cp .env.example .env.local  # preencha os endereços de recebimento
npm run dev
```

Para testar sem cobrança: `X402_DESLIGADO=true npm run dev`.

## Carteiras na testnet

1. **Stellar (recebimento):** crie um par de chaves no [Stellar Lab](https://lab.stellar.org/account/create), financie com o Friendbot e adicione trustline de USDC. O endereço público (G...) vai em `PAY_TO_STELLAR`.
2. **Base Sepolia (opcional):** um endereço EVM (0x...) em `PAY_TO_BASE`.
3. **Agente de teste (quem paga):** outra conta Stellar da testnet, com USDC do [faucet da Circle](https://faucet.circle.com). Rode:

```bash
STELLAR_PRIVATE_KEY=S... API_URL=http://localhost:3000 npm run client:pay
```

A chave secreta fica só no seu terminal; nunca no repositório nem na Vercel.

## Publicar na Vercel

1. Suba o projeto para um repositório no GitHub (com `data/series` preenchida pelo `npm run ingest`).
2. Importe na Vercel e configure as variáveis do `.env.example`. Com domínio próprio, defina também `URL_PUBLICA` (ex.: `https://seu-dominio`): é o endereço das instruções enviado aos agentes.
3. O GitHub Actions (`.github/workflows/ingest.yml`) atualiza as séries duas vezes por dia útil, consultando cada uma só quando pode haver dado novo (`novoDadoAposDias` em `lib/series/config.ts`), e faz commit do que deu certo, mesmo se alguma falhar; a Vercel publica de novo sozinha. Rode-o uma vez manualmente em *Actions → Run workflow*.
4. **Cobrança real exige o plano Pro da Vercel** (o Hobby é só para uso não comercial).

Para cobrar de verdade: `X402_REDE=mainnet`, endereços da mainnet e um facilitador de mainnet (por exemplo, o Built on Stellar/OpenZeppelin Channels em `FACILITATOR_STELLAR_URL` com a chave em `FACILITATOR_STELLAR_API_KEY`).

## Decisões e pendências

- **Sem banco de dados:** as séries ficam em JSON versionado (`data/series`). Simples e gratuito; dá para trocar por Postgres depois sem mexer nos cálculos.
- **Séries suspensas:** IGP-M, IGP-DI, IGP-10 (FGV) e CDI (B3) ficam desligados até confirmar a licença de revenda (`HABILITAR_SERIES_LICENCIADAS=true` liga).
- **A confirmar:** convenção de meses da Calculadora do Cidadão para índices de preço (padrão atual: inclui mês inicial e final); enquadramento do regime `fazenda_publica` contra os exemplos do Manual de Cálculos do CJF (2026) antes de oferecer para uso em juízo.
- Os resultados são informativos; o critério aplicável depende do contrato, da decisão ou da norma.
