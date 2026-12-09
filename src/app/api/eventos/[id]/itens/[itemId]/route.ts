import { NextResponse } from "next/server";
import { z } from "zod";
import { marcarEvento, requireGestor } from "@/lib/access";
import { pessoasNoEvento } from "@/lib/evento-dados";
import { prisma } from "@/lib/prisma";

const updateItemSchema = z.object({
  nome: z.string().trim().min(1).optional(),
  quantidade: z.coerce.number().positive().optional(),
  preco: z.coerce.number().min(0).optional(),
  status: z.enum(["COMPRAR", "COMPRADO", "BUSCANDO", "NO_CARRINHO"]).optional(),
  categoria: z.enum(["MERCADO", "ESPETO", "ETC"]).optional(),
  buscadoPorId: z.string().uuid().optional().nullable(),
  divididoPorIds: z.array(z.string().uuid()).optional(),
});

function serializeItem(item: {
  preco: { toNumber?: () => number } | number | string;
  divididoPor?: { id: string }[];
  [key: string]: unknown;
}) {
  return {
    ...item,
    preco: Number(item.preco),
    divididoPorIds: item.divididoPor?.map((pessoa) => pessoa.id) ?? [],
  };
}

const itemInclude = {
  buscadoPor: { select: { id: true, nome: true } },
  divididoPor: { select: { id: true, nome: true } },
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  try {
    const { id, itemId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.item.findFirst({
      where: { id: itemId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Item não encontrado." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const parsed = updateItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const { divididoPorIds, buscadoPorId, ...rest } = parsed.data;
    const responsavel =
      rest.status === "BUSCANDO" ? (buscadoPorId ?? null) : null;
    const pessoasOk = await pessoasNoEvento(id, [
      ...(divididoPorIds ?? []),
      rest.status === "BUSCANDO" ? responsavel : null,
      rest.status === undefined ? (buscadoPorId ?? null) : null,
    ]);
    if (!pessoasOk) {
      return NextResponse.json(
        { error: "Use apenas pessoas deste evento." },
        { status: 400 },
      );
    }

    const itemAtualizado = await prisma.item.update({
      where: { id: itemId },
      data: {
        ...rest,
        alteradoPor: auth.user.apelido,
        ...(rest.status !== undefined
          ? { buscadoPorId: responsavel }
          : buscadoPorId !== undefined
            ? { buscadoPorId }
            : {}),
        ...(divididoPorIds !== undefined
          ? {
              divididoPor: {
                set: divididoPorIds.map((pessoaId) => ({ id: pessoaId })),
              },
            }
          : {}),
      },
      include: itemInclude,
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializeItem(itemAtualizado));
  } catch (error) {
    console.error("Erro ao atualizar item:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar item." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  try {
    const { id, itemId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.item.findFirst({
      where: { id: itemId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Item não encontrado." },
        { status: 404 },
      );
    }

    await prisma.item.delete({ where: { id: itemId } });
    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Erro ao excluir item:", error);
    return NextResponse.json(
      { error: "Erro ao excluir item." },
      { status: 500 },
    );
  }
}
