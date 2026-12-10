import { NextResponse } from "next/server";
import { z } from "zod";
import { marcarEvento, requireGestor } from "@/lib/access";
import { pessoasNoEvento } from "@/lib/evento-dados";
import { prisma } from "@/lib/prisma";

const updateGastoSchema = z.object({
  nome: z.string().trim().min(1).optional(),
  valor: z.coerce.number().min(0).optional(),
  pagoPorIds: z.array(z.string().uuid()).optional(),
});

function serializeGasto(gasto: {
  valor: { toNumber?: () => number } | number | string;
  pagoPor?: { id: string }[];
  [key: string]: unknown;
}) {
  return {
    ...gasto,
    valor: Number(gasto.valor),
    pagoPorIds: gasto.pagoPor?.map((pessoa) => pessoa.id) ?? [],
  };
}

const gastoInclude = {
  pagoPor: { select: { id: true, nome: true } },
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; gastoId: string }> },
) {
  try {
    const { id, gastoId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.gastoAdicional.findFirst({
      where: { id: gastoId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Gasto não encontrado." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const parsed = updateGastoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const { pagoPorIds, ...rest } = parsed.data;
    const ids = pagoPorIds ? [...new Set(pagoPorIds)] : undefined;
    const pessoasOk = await pessoasNoEvento(id, ids ?? []);
    if (!pessoasOk) {
      return NextResponse.json(
        { error: "Use apenas pessoas deste evento." },
        { status: 400 },
      );
    }

    const gastoAtualizado = await prisma.gastoAdicional.update({
      where: { id: gastoId },
      data: {
        ...rest,
        alteradoPor: auth.user.apelido,
        ...(ids !== undefined
          ? {
              pagoPor: {
                set: ids.map((pessoaId) => ({ id: pessoaId })),
              },
            }
          : {}),
      },
      include: gastoInclude,
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializeGasto(gastoAtualizado));
  } catch (error) {
    console.error("Erro ao atualizar gasto adicional:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar gasto adicional." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; gastoId: string }> },
) {
  try {
    const { id, gastoId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.gastoAdicional.findFirst({
      where: { id: gastoId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Gasto não encontrado." },
        { status: 404 },
      );
    }

    await prisma.gastoAdicional.delete({ where: { id: gastoId } });
    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Erro ao excluir gasto adicional:", error);
    return NextResponse.json(
      { error: "Erro ao excluir gasto adicional." },
      { status: 500 },
    );
  }
}
