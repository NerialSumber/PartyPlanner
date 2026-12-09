"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { AlteradoPor } from "@/components/alterado-por";
import { SeletorGestores } from "@/components/seletor-gestores";
import { useSession } from "@/components/session-provider";
import { Button, Card, Modal, TextField } from "@/components/ui";
import type { EventoDTO, PerfilResumo } from "@/lib/evento-api";

async function fetchEventos(): Promise<EventoDTO[]> {
  const res = await fetch("/api/eventos", { cache: "no-store" });
  if (!res.ok) throw new Error("Falha ao carregar os eventos.");
  return res.json();
}

async function fetchPerfis(): Promise<PerfilResumo[]> {
  const res = await fetch("/api/usuarios", { cache: "no-store" });
  if (!res.ok) throw new Error("Falha ao carregar os apelidos.");
  return res.json();
}

export default function HomePage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useSession();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [gestorIds, setGestorIds] = useState<string[]>([]);
  const [erroNome, setErroNome] = useState("");

  const {
    data: eventos = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["eventos"],
    queryFn: fetchEventos,
  });

  const { data: perfis = [] } = useQuery({
    queryKey: ["usuarios"],
    queryFn: fetchPerfis,
    enabled: aberto && Boolean(user),
  });

  const criar = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/eventos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, gestorIds }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(data?.error ?? "Não foi possível criar o evento.");
      }
      return res.json() as Promise<EventoDTO>;
    },
    onSuccess: (evento) => {
      queryClient.invalidateQueries({ queryKey: ["eventos"] });
      toast.success("Evento criado.");
      setAberto(false);
      router.push(`/eventos/${evento.id}`);
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível criar o evento.",
      );
    },
  });

  function abrirCriacao() {
    setNome("");
    setErroNome("");
    setGestorIds(user ? [user.id] : []);
    setAberto(true);
  }

  function salvar(event: React.FormEvent) {
    event.preventDefault();
    if (!nome.trim()) {
      setErroNome("Informe o nome do evento.");
      return;
    }
    setErroNome("");
    criar.mutate();
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <header className="space-y-2">
            <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">
              Eventos
            </h1>
            <p className="text-sm text-gray-600 sm:text-base">
              Cada evento guarda quem pode gerenciar cardápio, estadia, compras,
              caronas e custos.
            </p>
          </header>
          {user ? (
            <Button type="button" onClick={abrirCriacao}>
              + Novo evento
            </Button>
          ) : (
            <Link href="/entrar">
              <Button type="button">Entrar para criar</Button>
            </Link>
          )}
        </div>

        {isLoading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-xl border border-gray-200 bg-white"
              />
            ))}
          </div>
        )}

        {isError && (
          <Card className="space-y-3 py-8 text-center">
            <p className="text-sm font-medium text-red-600">
              Não foi possível carregar os eventos.
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                queryClient.invalidateQueries({ queryKey: ["eventos"] })
              }
            >
              Tentar novamente
            </Button>
          </Card>
        )}

        {!isLoading && !isError && eventos.length === 0 && (
          <Card className="space-y-2 py-10 text-center">
            <p className="text-sm text-gray-600">Nenhum evento criado ainda.</p>
            {!user && (
              <p className="text-sm text-gray-500">
                Entre com um apelido para criar o primeiro.
              </p>
            )}
          </Card>
        )}

        {!isLoading && !isError && eventos.length > 0 && (
          <section
            aria-label="Lista de eventos"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            {eventos.map((evento) => (
              <Link
                key={evento.id}
                href={`/eventos/${evento.id}`}
                className="group block focus:outline-none"
              >
                <Card className="flex h-full flex-col justify-between gap-4 group-hover:border-indigo-400 group-hover:shadow-md">
                  <div className="space-y-2">
                    <h2 className="text-base font-semibold text-gray-900 group-hover:text-indigo-600">
                      {evento.nome}
                    </h2>
                    <p className="text-sm text-gray-600">
                      Pode gerenciar:{" "}
                      <span className="font-medium text-gray-800">
                        {evento.gestores
                          .map((gestor) => gestor.apelido)
                          .join(", ")}
                      </span>
                    </p>
                    <p className="text-xs text-gray-500">
                      Criado por {evento.criadoPor.apelido}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-gray-100 pt-3">
                    <AlteradoPor apelido={evento.alteradoPor} />
                    <span className="text-xs font-medium text-indigo-600">
                      Abrir →
                    </span>
                  </div>
                </Card>
              </Link>
            ))}
          </section>
        )}
      </div>

      <Modal
        isOpen={aberto}
        onClose={() => {
          if (!criar.isPending) setAberto(false);
        }}
        title="Novo evento"
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAberto(false)}
              disabled={criar.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="novo-evento"
              isLoading={criar.isPending}
            >
              Criar evento
            </Button>
          </>
        }
      >
        <form id="novo-evento" onSubmit={salvar} className="space-y-4">
          <TextField
            label="Nome do evento"
            value={nome}
            error={erroNome}
            onChange={(event) => setNome(event.target.value)}
          />
          {perfis.length === 0 ? (
            <p className="text-sm text-gray-500">Carregando apelidos...</p>
          ) : (
            <SeletorGestores
              perfis={perfis}
              selecionados={gestorIds}
              onChange={setGestorIds}
              fixos={user ? [user.id] : []}
              rotuloFixo="você"
            />
          )}
        </form>
      </Modal>
    </main>
  );
}
