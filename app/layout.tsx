import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { MARCA } from "./_components/marca";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", display: "swap" });

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : "http://localhost:3000";

const descricao =
  "Correção monetária, Taxa Legal, Selic, TR, poupança e PTAX com séries oficiais do Banco Central. API para agentes de IA, paga por chamada via x402 em USDC na Stellar.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: `${MARCA} · Correção monetária oficial para agentes de IA`,
  description: descricao,
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: MARCA,
    title: `${MARCA} · Correção monetária oficial, sob demanda`,
    description: descricao,
    url: "/",
  },
  twitter: { card: "summary", title: MARCA, description: descricao },
};

export const viewport: Viewport = {
  themeColor: "#070b14",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
