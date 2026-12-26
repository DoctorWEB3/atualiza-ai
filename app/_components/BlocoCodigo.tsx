"use client";

import { useRef, useState, type ReactNode } from "react";
import { IconCheck, IconCopy } from "./Icons";

export function BlocoCodigo({ children }: { children?: ReactNode }) {
  const pre = useRef<HTMLPreElement>(null);
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(pre.current?.textContent?.trimEnd() ?? "");
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <div className="doc-code">
      <button type="button" className="code-copy" onClick={copiar} data-copied={copiado} aria-live="polite" lang="pt-BR">
        {copiado ? <IconCheck /> : <IconCopy />}
        {copiado ? "Copiado" : "Copiar"}
      </button>
      <pre ref={pre} tabIndex={0}>
        {children}
      </pre>
    </div>
  );
}
