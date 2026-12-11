import { NextRequest, NextResponse } from "next/server";
import { documentacao } from "@/lib/docs";

export async function GET(req: NextRequest) {
  return NextResponse.json(documentacao(req.nextUrl.origin));
}
