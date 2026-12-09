"use client";

import { useParams } from "next/navigation";
import { EventoProvider } from "@/components/evento-provider";

export function EventoShell({ children }: { children: React.ReactNode }) {
  const params = useParams<{ id: string }>();
  const eventoId = Array.isArray(params.id) ? params.id[0] : params.id;

  return <EventoProvider eventoId={eventoId}>{children}</EventoProvider>;
}
