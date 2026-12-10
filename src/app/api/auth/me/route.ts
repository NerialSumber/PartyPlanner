import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/session";

export async function GET() {
  try {
    const user = await getSessionUser();
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Erro ao ler a sessão:", error);
    return NextResponse.json(
      { error: "Erro ao ler a sessão." },
      { status: 500 },
    );
  }
}
