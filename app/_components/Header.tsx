import { IconLogo } from "./Icons";
import { MARCA } from "./marca";

export function Header() {
  return (
    <header className="header">
      <div className="container header-inner">
        <a href="/#topo" className="logo" aria-label={`${MARCA}: início`}>
          <span className="logo-mark">
            <IconLogo />
          </span>
          <span>{MARCA}</span>
        </a>
        <nav className="nav" aria-label="Principal">
          <a href="/#como-funciona">Como funciona</a>
          <a href="/#precos">Preços</a>
          <a href="/agentes">Instruções para agentes</a>
          <a href="/api/docs">Docs</a>
          <a href="/.well-known/x402">Manifesto x402</a>
        </nav>
        <a href="/#testar" className="btn btn-primary header-cta">
          Testar a API
        </a>
      </div>
    </header>
  );
}
