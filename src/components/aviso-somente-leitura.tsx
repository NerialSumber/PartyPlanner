"use client";

import Link from "next/link";
import { useEvento } from "@/components/evento-provider";
import { useSession } from "@/components/session-provider";

export function AvisoSomenteLeitura() {
  const { user, loading } = useSession();
  const { podeGerenciar, carregando, evento } = useEvento();

  if (loading || carregando || podeGerenciar || !evento) return null;

  const apelidos = evento.gestores.map((gestor) => gestor.apelido);
  const nomes =
    apelidos.length <= 1
      ? (apelidos[0] ?? "")
      : apelidos.length === 2
        ? `${apelidos[0]} e ${apelidos[1]}`
        : `${apelidos.slice(0, -1).join(", ")} e ${apelidos[apelidos.length - 1]}`;

  return (
    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      {user ? (
        <>
          Você entrou como <strong>{user.apelido}</strong>. Só {nomes} podem
          alterar este evento.
        </>
      ) : (
        <>
          Consulta liberada.{" "}
          <Link href="/entrar" className="font-medium underline">
            Entre
          </Link>{" "}
          com um apelido da lista ({nomes}) para alterar.
        </>
      )}
    </p>
  );
}
