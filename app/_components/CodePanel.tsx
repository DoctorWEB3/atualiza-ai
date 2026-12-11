"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { IconCheck, IconCopy } from "./Icons";

export interface AbaCodigo {
  id: string;
  rotulo: string;
  /** Texto puro copiado para a área de transferência. */
  texto: string;
  /** Versão com realce de sintaxe (renderizada no servidor). */
  conteudo: ReactNode;
  rodape?: ReactNode;
}

export function CodePanel({ abas, titulo }: { abas: AbaCodigo[]; titulo: string }) {
  const [ativa, setAtiva] = useState(abas[0]?.id);
  const [copiado, setCopiado] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const base = useId();
  const aba = abas.find((a) => a.id === ativa) ?? abas[0];

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(aba.texto);
      setCopiado(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopiado(false), 1800);
    } catch {
      setCopiado(false);
    }
  }

  function teclado(e: React.KeyboardEvent<HTMLButtonElement>, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const prox = (i + (e.key === "ArrowRight" ? 1 : -1) + abas.length) % abas.length;
    setAtiva(abas[prox].id);
    document.getElementById(`${base}-tab-${abas[prox].id}`)?.focus();
  }

  return (
    <div className="code-panel">
      <div className="code-bar">
        <span className="code-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <div className="code-tabs" role="tablist" aria-label={titulo}>
          {abas.map((a, i) => (
            <button
              key={a.id}
              id={`${base}-tab-${a.id}`}
              type="button"
              role="tab"
              className="code-tab"
              aria-selected={a.id === aba.id}
              aria-controls={`${base}-painel`}
              tabIndex={a.id === aba.id ? 0 : -1}
              onClick={() => setAtiva(a.id)}
              onKeyDown={(e) => teclado(e, i)}
            >
              {a.rotulo}
            </button>
          ))}
        </div>
        <button type="button" className="code-copy" onClick={copiar} data-copied={copiado} aria-live="polite">
          {copiado ? <IconCheck /> : <IconCopy />}
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
      <pre className="code-body" id={`${base}-painel`} role="tabpanel" aria-labelledby={`${base}-tab-${aba.id}`} tabIndex={0}>
        <code>{aba.conteudo}</code>
      </pre>
      {aba.rodape ? <div className="code-status">{aba.rodape}</div> : null}
    </div>
  );
}
