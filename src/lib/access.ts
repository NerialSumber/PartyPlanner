import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, type SessionUser } from "@/lib/session";

type Access =
  | { user: SessionUser; response?: undefined }
  | { user?: undefined; response: NextResponse };

export async function requireUser(): Promise<Access> {
  const user = await getSessionUser();
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Entre para alterar os dados." },
        { status: 401 },
      ),
    };
  }
  return { user };
}

export async function requireGestor(eventoId: string): Promise<Access> {
  const auth = await requireUser();
  if (!auth.user) return auth;

  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    select: { gestores: { select: { id: true } } },
  });

  if (!evento) {
    return {
      response: NextResponse.json(
        { error: "Evento não encontrado." },
        { status: 404 },
      ),
    };
  }

  if (!evento.gestores.some((gestor) => gestor.id === auth.user.id)) {
    return {
      response: NextResponse.json(
        { error: "Você não pode alterar este evento." },
        { status: 403 },
      ),
    };
  }

  return { user: auth.user };
}

export async function marcarEvento(eventoId: string, apelido: string) {
  await prisma.evento.update({
    where: { id: eventoId },
    data: { alteradoPor: apelido },
  });
}

export async function garantirEvento(eventoId: string) {
  const evento = await prisma.evento.findUnique({
    where: { id: eventoId },
    select: { id: true },
  });
  if (evento) return null;
  return NextResponse.json(
    { error: "Evento não encontrado." },
    { status: 404 },
  );
}
