import { prisma } from "@/lib/prisma";

function unicos(ids: Array<string | null | undefined>) {
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}

export async function pessoasNoEvento(
  eventoId: string,
  ids: Array<string | null | undefined>,
) {
  const lista = unicos(ids);
  if (lista.length === 0) return true;
  const total = await prisma.pessoa.count({
    where: { eventoId, id: { in: lista } },
  });
  return total === lista.length;
}

export async function itensNoEvento(
  eventoId: string,
  ids: Array<string | null | undefined>,
) {
  const lista = unicos(ids);
  if (lista.length === 0) return true;
  const total = await prisma.item.count({
    where: { eventoId, id: { in: lista } },
  });
  return total === lista.length;
}
