import { NextResponse } from "next/server";
import { z } from "zod";
import { garantirEvento, marcarEvento, requireGestor } from "@/lib/access";
import { pessoasNoEvento } from "@/lib/evento-dados";
import { prisma } from "@/lib/prisma";

const createGastoSchema = z.object({
  nome: z.string().trim().min(1),
  valor: z.coerce.number().min(0),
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

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ausente = await garantirEvento(id);
    if (ausente) return ausente;

    const gastos = await prisma.gastoAdicional.findMany({
      where: { eventoId: id },
      include: gastoInclude,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(gastos.map(serializeGasto));
  } catch (error) {
    console.error("Erro ao listar gastos adicionais:", error);
    return NextResponse.json(
      { error: "Erro ao listar gastos adicionais." },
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
    const parsed = createGastoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const pagoPorIds = [...new Set(parsed.data.pagoPorIds ?? [])];
    const pessoasOk = await pessoasNoEvento(id, pagoPorIds);
    if (!pessoasOk) {
      return NextResponse.json(
        { error: "Use apenas pessoas deste evento." },
        { status: 400 },
      );
    }

    const novoGasto = await prisma.gastoAdicional.create({
      data: {
        nome: parsed.data.nome,
        valor: parsed.data.valor,
        eventoId: id,
        alteradoPor: auth.user.apelido,
        ...(pagoPorIds.length > 0
          ? {
              pagoPor: {
                connect: pagoPorIds.map((pessoaId) => ({ id: pessoaId })),
              },
            }
          : {}),
      },
      include: gastoInclude,
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializeGasto(novoGasto), { status: 201 });
  } catch (error) {
    console.error("Erro ao criar gasto adicional:", error);
    return NextResponse.json(
      { error: "Erro ao criar gasto adicional." },
      { status: 500 },
    );
  }
}
