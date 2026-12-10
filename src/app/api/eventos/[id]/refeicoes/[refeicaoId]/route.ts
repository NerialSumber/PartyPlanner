import { NextResponse } from "next/server";
import { z } from "zod";
import { marcarEvento, requireGestor } from "@/lib/access";
import { dataIsoSchema, diaPermitido } from "@/lib/dias";
import { itensNoEvento } from "@/lib/evento-dados";
import { prisma } from "@/lib/prisma";

const updateRefeicaoSchema = z.object({
  nome: z.string().trim().min(1).optional(),
  dia: dataIsoSchema.optional(),
  quantidadePessoas: z.coerce.number().int().min(1).optional(),
  itemIds: z.array(z.string().uuid()).optional(),
});

function serializeRefeicao(refeicao: {
  itens: Array<{ preco: { toNumber?: () => number } | number | string }>;
  [key: string]: unknown;
}) {
  return {
    ...refeicao,
    itens: refeicao.itens.map((item) => ({
      ...item,
      preco: Number(item.preco),
    })),
  };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; refeicaoId: string }> },
) {
  try {
    const { id, refeicaoId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.refeicao.findFirst({
      where: { id: refeicaoId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Refeição não encontrada." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const parsed = updateRefeicaoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    if (parsed.data.dia) {
      const diaNegado = await diaPermitido(id, parsed.data.dia);
      if (diaNegado) return diaNegado;
    }

    const { itemIds, ...rest } = parsed.data;
    if (itemIds !== undefined && !(await itensNoEvento(id, itemIds))) {
      return NextResponse.json(
        { error: "Use apenas itens deste evento." },
        { status: 400 },
      );
    }

    const refeicaoAtualizada = await prisma.refeicao.update({
      where: { id: refeicaoId },
      data: {
        ...rest,
        alteradoPor: auth.user.apelido,
        ...(itemIds !== undefined
          ? { itens: { set: itemIds.map((itemId) => ({ id: itemId })) } }
          : {}),
      },
      include: { itens: true },
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializeRefeicao(refeicaoAtualizada));
  } catch (error) {
    console.error("Erro ao atualizar refeição:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar refeição." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; refeicaoId: string }> },
) {
  try {
    const { id, refeicaoId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.refeicao.findFirst({
      where: { id: refeicaoId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Refeição não encontrada." },
        { status: 404 },
      );
    }

    await prisma.refeicao.delete({ where: { id: refeicaoId } });
    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Erro ao excluir refeição:", error);
    return NextResponse.json(
      { error: "Erro ao excluir refeição." },
      { status: 500 },
    );
  }
}
