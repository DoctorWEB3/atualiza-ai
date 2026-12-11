import type { ReactNode } from "react";

/** Realce de sintaxe mínimo para JSON, feito no servidor (sem biblioteca). */
export function realcarJson(texto: string, destaque?: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false|null)|([{}[\],:])/g;
  let ultimo = 0;
  let chaveAnterior = "";
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) out.push(texto.slice(ultimo, m.index));
    const [tudo, str, doisPontos, num, lit, punc] = m;
    if (str && doisPontos) {
      chaveAnterior = str.slice(1, -1);
      out.push(<span key={k++} className="t-key">{str}</span>, <span key={k++} className="t-punc">{doisPontos}</span>);
    } else if (str) {
      const cls = destaque && chaveAnterior === destaque ? "t-hi" : "t-str";
      out.push(<span key={k++} className={cls}>{str}</span>);
      chaveAnterior = "";
    } else if (num || lit) {
      out.push(<span key={k++} className="t-num">{tudo}</span>);
      chaveAnterior = "";
    } else if (punc) {
      out.push(<span key={k++} className="t-punc">{punc}</span>);
    }
    ultimo = m.index + tudo.length;
  }
  if (ultimo < texto.length) out.push(texto.slice(ultimo));
  return out;
}

/** Realce para um comando curl; o corpo entre aspas simples é tratado como JSON. */
export function realcarShell(texto: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(^|\n)(curl)\b|(\s)(-{1,2}[A-Za-z-]+)|'([^']*)'|("[^"]*")|(\\)(?=\n)|(https?:\/\/\S+)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) out.push(texto.slice(ultimo, m.index));
    const [tudo, quebra, cmd, espaco, flag, simples, dupla, barra, url] = m;
    if (cmd) out.push(quebra, <span key={k++} className="t-cmd">{cmd}</span>);
    else if (flag) out.push(espaco, <span key={k++} className="t-flag">{flag}</span>);
    else if (simples !== undefined)
      out.push(<span key={k++} className="t-str">&apos;</span>, <span key={k++}>{realcarJson(simples)}</span>, <span key={k++} className="t-str">&apos;</span>);
    else if (dupla) out.push(<span key={k++} className="t-str">{dupla}</span>);
    else if (barra) out.push(<span key={k++} className="t-punc">{barra}</span>);
    else if (url) out.push(<span key={k++} className="t-key">{url}</span>);
    ultimo = m.index + tudo.length;
  }
  if (ultimo < texto.length) out.push(texto.slice(ultimo));
  return out;
}
