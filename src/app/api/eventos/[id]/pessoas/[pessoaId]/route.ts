import { NextResponse } from "next/server";
import { z } from "zod";
import { marcarEvento, requireGestor } from "@/lib/access";
import { dataIsoSchema, diaPermitido } from "@/lib/dias";
import { prisma } from "@/lib/prisma";

const updatePessoaSchema = z.object({
  nome: z.string().trim().min(1).optional(),
  diaChegada: dataIsoSchema.optional(),
  horarioChegada: z.string().trim().min(1).optional(),
  diaSaida: dataIsoSchema.optional(),
  horarioSaida: z.string().trim().min(1).optional(),
  dormir: z.boolean().optional(),
  valorPago: z.coerce.number().min(0).optional(),
  valorAPagar: z.coerce.number().min(0).optional(),
});

function serializePessoa(pessoa: {
  valorPago: { toNumber?: () => number } | number | string;
  valorAPagar: { toNumber?: () => number } | number | string;
  [key: string]: unknown;
}) {
  return {
    ...pessoa,
    valorPago: Number(pessoa.valorPago),
    valorAPagar: Number(pessoa.valorAPagar),
  };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string; pessoaId: string }> },
) {
  try {
    const { id, pessoaId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.pessoa.findFirst({
      where: { id: pessoaId, eventoId: id },
      select: { id: true, diaChegada: true, diaSaida: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Pessoa não encontrada." },
        { status: 404 },
      );
    }

    const body = await request.json();
    const parsed = updatePessoaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const diaChegada = parsed.data.diaChegada ?? existente.diaChegada;
    const diaSaida = parsed.data.diaSaida ?? existente.diaSaida;
    if (diaSaida < diaChegada) {
      return NextResponse.json(
        { error: "O dia de saída não pode ser anterior ao dia de chegada." },
        { status: 400 },
      );
    }
    const diaNegado = await diaPermitido(id, diaChegada, diaSaida);
    if (diaNegado) return diaNegado;

    const pessoaAtualizada = await prisma.pessoa.update({
      where: { id: pessoaId },
      data: {
        ...parsed.data,
        alteradoPor: auth.user.apelido,
      },
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializePessoa(pessoaAtualizada));
  } catch (error) {
    console.error("Erro ao atualizar pessoa:", error);
    return NextResponse.json(
      { error: "Erro ao atualizar pessoa." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string; pessoaId: string }> },
) {
  try {
    const { id, pessoaId } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const existente = await prisma.pessoa.findFirst({
      where: { id: pessoaId, eventoId: id },
      select: { id: true },
    });
    if (!existente) {
      return NextResponse.json(
        { error: "Pessoa não encontrada." },
        { status: 404 },
      );
    }

    await prisma.pessoa.delete({ where: { id: pessoaId } });
    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Erro ao excluir pessoa:", error);
    return NextResponse.json(
      { error: "Erro ao excluir pessoa." },
      { status: 500 },
    );
  }
}
