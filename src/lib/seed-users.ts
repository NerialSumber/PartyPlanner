import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/session";

const CONTAS = [
  { apelido: "Ana", senha: "ana123" },
  { apelido: "Bruno", senha: "bruno123" },
  { apelido: "Carla", senha: "carla123" },
];

let pending: Promise<void> | null = null;

async function seed() {
  for (const conta of CONTAS) {
    await prisma.usuario.upsert({
      where: { apelido: conta.apelido },
      update: {},
      create: {
        apelido: conta.apelido,
        senhaHash: hashPassword(conta.senha),
      },
    });
  }
}

export function ensureSeedUsers() {
  if (!pending) {
    pending = seed().catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}
