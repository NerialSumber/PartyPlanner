import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/access";
import { dataValida, ordenarDias } from "@/lib/dias";
import { prisma } from "@/lib/prisma";

const eventoInclude = {
  criadoPor: { select: { id: true, apelido: true } },
  gestores: {
    select: { id: true, apelido: true },
    orderBy: { apelido: "asc" as const },
  },
};

const createEventoSchema = z.object({
  nome: z.string().trim().min(1).max(80),
  gestorIds: z.array(z.string().uuid()).default([]),
  dias: z.array(z.string()).min(1),
});

async function gestoresValidos(ids: string[]) {
  const unicos = [...new Set(ids)];
  const encontrados = await prisma.usuario.findMany({
    where: { id: { in: unicos } },
    select: { id: true },
  });
  return encontrados.length === unicos.length ? unicos : null;
}

export async function GET() {
  try {
    const eventos = await prisma.evento.findMany({
      include: eventoInclude,
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json(eventos);
  } catch (error) {
    console.error("Erro ao listar eventos:", error);
    return NextResponse.json(
      { error: "Erro ao listar eventos." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireUser();
    if (!auth.user) return auth.response;

    const body = await request.json();
    const parsed = createEventoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const gestorIds = await gestoresValidos([
      ...parsed.data.gestorIds,
      auth.user.id,
    ]);
    if (!gestorIds) {
      return NextResponse.json(
        { error: "Escolha apenas apelidos cadastrados." },
        { status: 400 },
      );
    }

    if (
      parsed.data.dias.some((dia) => !dataValida(dia)) ||
      new Set(parsed.data.dias).size !== parsed.data.dias.length
    ) {
      return NextResponse.json(
        { error: "Informe datas válidas, sem repetir." },
        { status: 400 },
      );
    }

    const evento = await prisma.evento.create({
      data: {
        nome: parsed.data.nome,
        dias: ordenarDias(parsed.data.dias),
        criadoPorId: auth.user.id,
        alteradoPor: auth.user.apelido,
        gestores: { connect: gestorIds.map((id) => ({ id })) },
      },
      include: eventoInclude,
    });

    return NextResponse.json(evento, { status: 201 });
  } catch (error) {
    console.error("Erro ao criar evento:", error);
    return NextResponse.json(
      { error: "Erro ao criar evento." },
      { status: 500 },
    );
  }
}
