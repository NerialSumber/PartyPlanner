import { NextResponse } from "next/server";
import { z } from "zod";
import { garantirEvento, marcarEvento, requireGestor } from "@/lib/access";
import { dataIsoSchema, diaPermitido } from "@/lib/dias";
import { prisma } from "@/lib/prisma";

const pessoaSchema = z
  .object({
    nome: z.string().trim().min(1),
    diaChegada: dataIsoSchema,
    horarioChegada: z.string().trim().min(1),
    diaSaida: dataIsoSchema,
    horarioSaida: z.string().trim().min(1),
    dormir: z.boolean().default(false),
    valorPago: z.coerce.number().min(0).default(0),
    valorAPagar: z.coerce.number().min(0).default(0),
  })
  .superRefine((data, ctx) => {
    if (data.diaSaida < data.diaChegada) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["diaSaida"],
        message: "O dia de saída não pode ser anterior ao dia de chegada.",
      });
    }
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

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const ausente = await garantirEvento(id);
    if (ausente) return ausente;

    const pessoas = await prisma.pessoa.findMany({
      where: { eventoId: id },
      orderBy: { nome: "asc" },
    });
    return NextResponse.json(pessoas.map(serializePessoa));
  } catch (error) {
    console.error("Erro ao listar pessoas:", error);
    return NextResponse.json(
      { error: "Erro ao listar pessoas." },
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
    const parsed = pessoaSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const diaNegado = await diaPermitido(
      id,
      parsed.data.diaChegada,
      parsed.data.diaSaida,
    );
    if (diaNegado) return diaNegado;

    const novaPessoa = await prisma.pessoa.create({
      data: {
        ...parsed.data,
        eventoId: id,
        alteradoPor: auth.user.apelido,
      },
    });

    await marcarEvento(id, auth.user.apelido);
    return NextResponse.json(serializePessoa(novaPessoa), { status: 201 });
  } catch (error) {
    console.error("Erro ao criar pessoa:", error);
    return NextResponse.json(
      { error: "Erro ao criar pessoa." },
      { status: 500 },
    );
  }
}
