import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  dataIsoSchema,
  dataValida,
  formatarDia,
  ordenarDias,
  resumirDias,
} from "@/lib/datas";

export { dataIsoSchema, dataValida, formatarDia, ordenarDias, resumirDias };

export async function diaPermitido(eventoId: string, ...dias: string[]) {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    select: { dias: true },
  });
  if (!evento) {
    return NextResponse.json(
      { error: "Evento não encontrado." },
      { status: 404 },
    );
  }
  if (dias.some((dia) => !evento.dias.includes(dia))) {
    return NextResponse.json(
      { error: "Escolha uma data deste evento." },
      { status: 400 },
    );
  }
  return null;
}

export type DiaAlteracao = { de: string | null; data: string };

export async function aplicarDias(eventoId: string, itens: DiaAlteracao[]) {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    select: { dias: true },
  });
  if (!evento) {
    return NextResponse.json(
      { error: "Evento não encontrado." },
      { status: 404 },
    );
  }

  if (itens.length === 0 || itens.some((item) => !dataValida(item.data))) {
    return NextResponse.json(
      { error: "Informe pelo menos uma data válida." },
      { status: 400 },
    );
  }
  if (
    itens.some((item) => item.de !== null && !evento.dias.includes(item.de))
  ) {
    return NextResponse.json(
      { error: "Uma das datas originais não pertence a este evento." },
      { status: 400 },
    );
  }

  const destinos = itens.map((item) => item.data);
  if (new Set(destinos).size !== destinos.length) {
    return NextResponse.json(
      { error: "Não repita a mesma data." },
      { status: 400 },
    );
  }

  const mantidos = new Set(itens.flatMap((item) => (item.de ? [item.de] : [])));
  const removidos = evento.dias.filter((dia) => !mantidos.has(dia));

  if (removidos.length > 0) {
    const [pessoas, carros, refeicoes] = await Promise.all([
      prisma.pessoa.count({
        where: {
          eventoId,
          OR: [
            { diaChegada: { in: removidos } },
            { diaSaida: { in: removidos } },
          ],
        },
      }),
      prisma.carro.count({
        where: { eventoId, saidaDia: { in: removidos } },
      }),
      prisma.refeicao.count({
        where: { eventoId, dia: { in: removidos } },
      }),
    ]);
    if (pessoas + carros + refeicoes > 0) {
      return NextResponse.json(
        {
          error:
            "Há estadia, cardápio ou caronas nessas datas. Apague esses registros antes de remover o dia.",
        },
        { status: 400 },
      );
    }
  }

  const renomes = itens.filter(
    (item): item is { de: string; data: string } =>
      item.de !== null && item.de !== item.data,
  );

  await prisma.$transaction(async (tx) => {
    for (const renome of renomes) {
      const temporario = `tmp:${renome.de}`;
      await tx.pessoa.updateMany({
        where: { eventoId, diaChegada: renome.de },
        data: { diaChegada: temporario },
      });
      await tx.pessoa.updateMany({
        where: { eventoId, diaSaida: renome.de },
        data: { diaSaida: temporario },
      });
      await tx.carro.updateMany({
        where: { eventoId, saidaDia: renome.de },
        data: { saidaDia: temporario },
      });
      await tx.refeicao.updateMany({
        where: { eventoId, dia: renome.de },
        data: { dia: temporario },
      });
    }
    for (const renome of renomes) {
      const temporario = `tmp:${renome.de}`;
      await tx.pessoa.updateMany({
        where: { eventoId, diaChegada: temporario },
        data: { diaChegada: renome.data },
      });
      await tx.pessoa.updateMany({
        where: { eventoId, diaSaida: temporario },
        data: { diaSaida: renome.data },
      });
      await tx.carro.updateMany({
        where: { eventoId, saidaDia: temporario },
        data: { saidaDia: renome.data },
      });
      await tx.refeicao.updateMany({
        where: { eventoId, dia: temporario },
        data: { dia: renome.data },
      });
    }
    await tx.evento.update({
      where: { id: eventoId },
      data: { dias: ordenarDias(destinos) },
    });
  });

  return null;
}
