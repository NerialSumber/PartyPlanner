import { NextResponse } from "next/server";
import { z } from "zod";
import { garantirEvento, marcarEvento, requireGestor } from "@/lib/access";
import { dataIsoSchema, diaPermitido } from "@/lib/dias";
import { pessoasNoEvento } from "@/lib/evento-dados";
import { prisma } from "@/lib/prisma";

const carroSchema = z.object({
  motorista: z.string().trim().min(1),
  vagas: z.coerce.number().int().min(0),
  saidaDia: dataIsoSchema,
  saidaHora: z.string().trim().min(1),
  passageiroIds: z.array(z.string().uuid()).default([]),
});

const carroInclude = {
  passageiros: { select: { id: true, nome: true } },
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ausente = await garantirEvento(id);
    if (ausente) return ausente;

    const carros = await prisma.carro.findMany({
      where: { eventoId: id },
      include: carroInclude,
      orderBy: { saidaHora: "asc" },
    });

    return NextResponse.json(carros);
  } catch (error) {
    console.error("Erro ao listar carros:", error);
    return NextResponse.json(
      { error: "Erro ao listar carros." },
      { status: 500 },
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const auth = await requireGestor(id);
    if (!auth.user) return auth.response;

    const body = await request.json();
    const parsed = carroSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const diaNegado = await diaPermitido(id, parsed.data.saidaDia);
    if (diaNegado) return diaNegado;

    const { passageiroIds, ...rest } = parsed.data;
    if (!(await pessoasNoEvento(id, passageiroIds))) {
      return NextResponse.json(
        { error: "Use apenas pessoas deste evento." },
        { status: 400 },
      );
    }

    const novoCarro = await prisma.carro.create({
      data: {
        ...rest,
        eventoId: id,
        alteradoPor: auth.user.apelido,
        passageiros: {
          connect: passageiroIds.map((pessoaId) => ({ id: pessoaId })),
        },
      },
      include: carroInclude,
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(novoCarro, { status: 201 });
  } catch (error) {
    console.error("Erro ao criar carro:", error);
    return NextResponse.json(
      { error: "Erro ao criar carro." },
      { status: 500 },
    );
  }
}
