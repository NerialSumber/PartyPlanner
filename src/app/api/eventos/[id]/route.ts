import { NextResponse } from "next/server";
import { z } from "zod";
import { requireGestor } from "@/lib/access";
import { aplicarDias } from "@/lib/dias";
import { prisma } from "@/lib/prisma";

const eventoInclude = {
  criadoPor: { select: { id: true, apelido: true } },
  gestores: {
    select: { id: true, apelido: true },
    orderBy: { apelido: "asc" as const },
  },
};

const updateEventoSchema = z.object({
  nome: z.string().trim().min(1).max(80).optional(),
  gestorIds: z.array(z.string().uuid()).optional(),
  dias: z
    .array(
      z.object({
        de: z.string().nullable(),
        data: z.string(),
      }),
    )
    .optional(),
});

async function gestoresValidos(ids: string[]) {
  const unicos = [...new Set(ids)];
  const encontrados = await prisma.usuario.findMany({
    where: { id: { in: unicos } },
    select: { id: true },
  });
  return encontrados.length === unicos.length ? unicos : null;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const evento = await prisma.evento.findUnique({
      where: { id },
      include: eventoInclude,
    });

    if (!evento) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      );
    }

    return NextResponse.json(evento);
  } catch (error) {
    console.error("Erro ao carregar evento:", error);
    return NextResponse.json(
      { error: "Erro ao carregar evento." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const atual = await prisma.evento.findUnique({
      where: { id },
      select: { criadoPorId: true },
    });
    if (!atual) {
      return NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const parsed = updateEventoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    let gestorIds: string[] | null = null;
    if (parsed.data.gestorIds) {
      gestorIds = await gestoresValidos([
        ...parsed.data.gestorIds,
        atual.criadoPorId,
      ]);
      if (!gestorIds) {
        return NextResponse.json(
          { error: "Escolha apenas apelidos cadastrados." },
          { status: 400 },
        );
      }
    }

    if (parsed.data.dias) {
      const diasInvalidos = await aplicarDias(id, parsed.data.dias);
      if (diasInvalidos) return diasInvalidos;
    }

    const evento = await prisma.evento.update({
      where: { id },
      data: {
        ...(parsed.data.nome !== undefined ? { nome: parsed.data.nome } : {}),
        alteradoPor: auth.user.apelido,
        ...(gestorIds
          ? {
              gestores: {
                set: gestorIds.map((gestorId) => ({ id: gestorId })),
              },
            }
          : {}),
      },
      include: eventoInclude,
    });

    return NextResponse.json(evento);
  } catch (error) {
    console.error("Erro ao atualizar evento:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar evento." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    await prisma.evento.delete({ where: { id } });
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Erro ao excluir evento:", error);
    return NextResponse.json(
      { error: "Erro ao excluir evento." },
      { status: 500 },
    );
  }
}
