import { instrucoes } from "@/lib/agentes";

export const runtime = "nodejs";
// Rede e preços vêm do ambiente em tempo de execução.
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(instrucoes(), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
