import { Header } from "./_components/Header";
import { Hero } from "./_components/Hero";
import { Playground } from "./_components/Playground";
import { ComoFunciona, Numeros, Precos, Regimes, Rodape } from "./_components/Secoes";
import { precoMinimo, precos } from "./_components/precos";

export default function Home() {
  return (
    <>
      <a href="#conteudo" className="skip-link">
        Pular para o conteúdo
      </a>
      <Header />
      <main id="conteudo">
        <Hero precoAtualizar={precos.atualizar} />
        <Numeros precoMinimo={precoMinimo} />
        <ComoFunciona />
        <Precos precos={precos} />
        <Regimes />
        <Playground precoAtualizar={precos.atualizar} />
      </main>
      <Rodape />
    </>
  );
}
