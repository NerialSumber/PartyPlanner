import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/session";

export async function POST() {
  try {
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro ao sair:", error);
    return NextResponse.json({ error: "Erro ao sair." }, { status: 500 });
  }
}
