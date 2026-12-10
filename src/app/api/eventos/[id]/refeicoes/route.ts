import { NextResponse } from "next/server";
import { z } from "zod";
import { garantirEvento, marcarEvento, requireGestor } from "@/lib/access";
import { itensNoEvento } from "@/lib/evento-dados";
import { dataIsoSchema, diaPermitido } from "@/lib/dias";
import { prisma } from "@/lib/prisma";

const refeicaoSchema = z.object({
  nome: z.string().trim().min(1),
  dia: dataIsoSchema,
  quantidadePessoas: z.coerce.number().int().min(1),
  itemIds: z.array(z.string().uuid()).default([]),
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

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ausente = await garantirEvento(id);
    if (ausente) return ausente;

    const refeicoes = await prisma.refeicao.findMany({
      where: { eventoId: id },
      include: { itens: true },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(refeicoes.map(serializeRefeicao));
  } catch (error) {
    console.error("Erro ao listar refeições:", error);
    return NextResponse.json(
      { error: "Erro ao listar refeições." },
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
    const parsed = refeicaoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const diaNegado = await diaPermitido(id, parsed.data.dia);
    if (diaNegado) return diaNegado;

    const { itemIds, ...rest } = parsed.data;
    if (!(await itensNoEvento(id, itemIds))) {
      return NextResponse.json(
        { error: "Use apenas itens deste evento." },
        { status: 400 },
      );
    }

    const novaRefeicao = await prisma.refeicao.create({
      data: {
        ...rest,
        eventoId: id,
        alteradoPor: auth.user.apelido,
        itens: {
          connect: itemIds.map((itemId) => ({ id: itemId })),
        },
      },
      include: { itens: true },
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializeRefeicao(novaRefeicao), { status: 201 });
  } catch (error) {
    console.error("Erro ao criar refeição:", error);
    return NextResponse.json(
      { error: "Erro ao criar refeição." },
      { status: 500 },
    );
  }
}
