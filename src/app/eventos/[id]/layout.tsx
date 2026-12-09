import { Suspense } from "react";
import { EventoShell } from "@/components/evento-shell";

export default function EventoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <p className="px-4 py-8 text-sm text-gray-500">Carregando evento...</p>
      }
    >
      <EventoShell>{children}</EventoShell>
    </Suspense>
  );
}
