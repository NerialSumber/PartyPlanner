import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ensureSeedUsers } from "@/lib/seed-users";
import { setSessionCookie, verifyPassword } from "@/lib/session";

const loginSchema = z.object({
  apelido: z.string().trim().min(1),
  senha: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    await ensureSeedUsers();
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Informe apelido e senha." },
        { status: 400 },
      );
    }

    const usuario = await prisma.usuario.findFirst({
      where: {
        apelido: { equals: parsed.data.apelido, mode: "insensitive" },
      },
    });

    if (!usuario || !verifyPassword(parsed.data.senha, usuario.senhaHash)) {
      return NextResponse.json(
        { error: "Apelido ou senha incorretos." },
        { status: 401 },
      );
    }

    const user = { id: usuario.id, apelido: usuario.apelido };
    await setSessionCookie(user);
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Erro ao entrar:", error);
    return NextResponse.json({ error: "Erro ao entrar." }, { status: 500 });
  }
}
