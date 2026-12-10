import { NextResponse } from "next/server";
import { z } from "zod";
import { marcarEvento, requireGestor } from "@/lib/access";
import { dataIsoSchema, diaPermitido } from "@/lib/dias";
import { pessoasNoEvento } from "@/lib/evento-dados";
import { prisma } from "@/lib/prisma";

const updateCarroSchema = z.object({
  motorista: z.string().trim().min(1).optional(),
  vagas: z.coerce.number().int().min(0).optional(),
  saidaDia: dataIsoSchema.optional(),
  saidaHora: z.string().trim().min(1).optional(),
  passageiroIds: z.array(z.string().uuid()).optional(),
});

const carroInclude = {
  passageiros: { select: { id: true, nome: true } },
};

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; carroId: string }> },
) {
  try {
    const { id, carroId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.carro.findFirst({
      where: { id: carroId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Carro não encontrado." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const parsed = updateCarroSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    if (parsed.data.saidaDia) {
      const diaNegado = await diaPermitido(id, parsed.data.saidaDia);
      if (diaNegado) return diaNegado;
    }

    const { passageiroIds, ...rest } = parsed.data;
    if (
      passageiroIds !== undefined &&
      !(await pessoasNoEvento(id, passageiroIds))
    ) {
      return NextResponse.json(
        { error: "Use apenas pessoas deste evento." },
        { status: 400 },
      );
    }

    const carroAtualizado = await prisma.carro.update({
      where: { id: carroId },
      data: {
        ...rest,
        alteradoPor: auth.user.apelido,
        ...(passageiroIds !== undefined
          ? {
              passageiros: {
                set: passageiroIds.map((pessoaId) => ({ id: pessoaId })),
              },
            }
          : {}),
      },
      include: carroInclude,
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(carroAtualizado);
  } catch (error) {
    console.error("Erro ao atualizar carro:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar carro." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; carroId: string }> },
) {
  try {
    const { id, carroId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.carro.findFirst({
      where: { id: carroId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Carro não encontrado." },
        { status: 404 },
      );
    }

    await prisma.carro.delete({ where: { id: carroId } });
    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Erro ao excluir carro:", error);
    return NextResponse.json(
      { error: "Erro ao excluir carro." },
      { status: 500 },
    );
  }
}
