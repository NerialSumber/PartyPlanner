import { NextResponse } from "next/server";
import { requireUser } from "@/lib/access";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const auth = await requireUser();
    if (!auth.user) return auth.response;

    const usuarios = await prisma.usuario.findMany({
      select: { id: true, apelido: true },
      orderBy: { apelido: "asc" },
    });

    return NextResponse.json(usuarios);
  } catch (error) {
    console.error("Erro ao listar perfis:", error);
    return NextResponse.json(
      { error: "Erro ao listar perfis." },
      { status: 500 },
    );
  }
}
