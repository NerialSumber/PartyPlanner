import { NextResponse } from "next/server";
import { z } from "zod";
import { garantirEvento, marcarEvento, requireGestor } from "@/lib/access";
import { pessoasNoEvento } from "@/lib/evento-dados";
import { prisma } from "@/lib/prisma";

const createItemSchema = z
  .object({
    nome: z.string().trim().min(1),
    quantidade: z.coerce.number().positive(),
    preco: z.coerce.number().min(0),
    status: z
      .enum(["COMPRAR", "COMPRADO", "BUSCANDO", "NO_CARRINHO"])
      .default("COMPRAR"),
    categoria: z.enum(["MERCADO", "ESPETO", "ETC"]).default("MERCADO"),
    buscadoPorId: z.string().uuid().optional().nullable(),
    divididoPorIds: z.array(z.string().uuid()).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "BUSCANDO" && !data.buscadoPorId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["buscadoPorId"],
        message: "Selecione quem está buscando o item.",
      });
    }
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

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ausente = await garantirEvento(id);
    if (ausente) return ausente;

    const itens = await prisma.item.findMany({
      where: { eventoId: id },
      include: itemInclude,
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(itens.map(serializeItem));
  } catch (error) {
    console.error("Erro ao listar itens:", error);
    return NextResponse.json(
      { error: "Erro ao listar itens." },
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
    const parsed = createItemSchema.safeParse(body);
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
      responsavel,
    ]);
    if (!pessoasOk) {
      return NextResponse.json(
        { error: "Use apenas pessoas deste evento." },
        { status: 400 },
      );
    }

    const novoItem = await prisma.item.create({
      data: {
        ...rest,
        eventoId: id,
        alteradoPor: auth.user.apelido,
        buscadoPorId: responsavel,
        ...(divididoPorIds && divididoPorIds.length > 0
          ? {
              divididoPor: {
                connect: divididoPorIds.map((pessoaId) => ({ id: pessoaId })),
              },
            }
          : {}),
      },
      include: itemInclude,
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializeItem(novoItem), { status: 201 });
  } catch (error) {
    console.error("Erro ao criar item:", error);
    return NextResponse.json({ error: "Erro ao criar item." }, { status: 500 });
  }
}
