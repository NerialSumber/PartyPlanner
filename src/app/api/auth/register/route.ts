import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, setSessionCookie } from "@/lib/session";

const registerSchema = z.object({
  apelido: z.string().trim().min(2).max(32),
  senha: z.string().min(4).max(72),
});

function conflitoUnico(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      const apelidoCurto = parsed.error.issues.some(
        (issue) => issue.path[0] === "apelido",
      );
      return NextResponse.json(
        {
          error: apelidoCurto
            ? "O apelido precisa ter entre 2 e 32 caracteres."
            : "A senha precisa ter pelo menos 4 caracteres.",
        },
        { status: 400 },
      );
    }

    const existente = await prisma.usuario.findFirst({
      where: {
        apelido: { equals: parsed.data.apelido, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (existente) {
      return NextResponse.json(
        { error: "Esse apelido já está em uso." },
        { status: 409 },
      );
    }

    const usuario = await prisma.usuario.create({
      data: {
        apelido: parsed.data.apelido,
        senhaHash: hashPassword(parsed.data.senha),
      },
      select: { id: true, apelido: true },
    });

    await setSessionCookie(usuario);
    return NextResponse.json({ user: usuario }, { status: 201 });
  } catch (error) {
    if (conflitoUnico(error)) {
      return NextResponse.json(
        { error: "Esse apelido já está em uso." },
        { status: 409 },
      );
    }
    console.error("Erro ao criar apelido:", error);
    return NextResponse.json(
      { error: "Não foi possível criar o apelido." },
      { status: 500 },
    );
  }
}
