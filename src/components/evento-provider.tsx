"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import Link from "next/link";
import type { EventoDTO } from "@/lib/evento-api";
import { useSession } from "@/components/session-provider";

type EventoValue = {
  eventoId: string;
  evento: EventoDTO | null;
  carregando: boolean;
  podeGerenciar: boolean;
};

const EventoContext = createContext<EventoValue | null>(null);

async function fetchEvento(eventoId: string): Promise<EventoDTO> {
  const res = await fetch(`/api/eventos/${eventoId}`, { cache: "no-store" });
  if (!res.ok) {
    const error = new Error("Evento não encontrado.") as Error & {
      status?: number;
    };
    error.status = res.status;
    throw error;
  }
  return res.json();
}

export function EventoProvider({
  eventoId,
  children,
}: {
  eventoId: string;
  children: React.ReactNode;
}) {
  const { user, loading: sessaoCarregando } = useSession();
  const query = useQuery({
    queryKey: ["evento", eventoId],
    queryFn: () => fetchEvento(eventoId),
    enabled: Boolean(eventoId),
    retry: false,
  });

  if (query.isError) {
    return (
      <main className="min-h-screen bg-gray-50 px-4 py-10">
        <div className="mx-auto max-w-lg space-y-3 text-center">
          <h1 className="text-xl font-semibold text-gray-900">
            Evento não encontrado
          </h1>
          <p className="text-sm text-gray-600">
            Esse evento não existe ou foi removido.
          </p>
          <Link href="/" className="text-sm font-medium text-indigo-600">
            Voltar para os eventos
          </Link>
        </div>
      </main>
    );
  }

  const evento = query.data ?? null;
  const podeGerenciar = Boolean(
    user && evento?.gestores.some((gestor) => gestor.id === user.id),
  );

  return (
    <EventoContext.Provider
      value={{
        eventoId,
        evento,
        carregando: query.isLoading || sessaoCarregando,
        podeGerenciar,
      }}
    >
      {children}
    </EventoContext.Provider>
  );
}

export function useEvento() {
  const value = useContext(EventoContext);
  if (!value) {
    throw new Error("useEvento precisa do layout do evento");
  }
  return value;
}
